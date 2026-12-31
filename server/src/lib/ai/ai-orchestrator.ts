import { setAICredentialSource } from "./ai-response-context.js";
import { aiManager } from "./ai-engine.js";
import { OpenAIProvider } from "./providers/OpenAIProvider.js";
import { GeminiProvider } from "./providers/GeminiProvider.js";
import { OpenRouterProvider } from "./providers/OpenRouterProvider.js";
import { CompatibleProvider } from "./providers/CompatibleProvider.js";
import { isCompatibleProvider } from "./providers/provider-catalog.js";
import { getUserAIProviderSettings, resolveUserProviderApiKeys } from "../../services/user-ai-provider.service.js";
import { assertAIQuota, assertFreeTaskQuota, commitAIUsage, releaseAIQuota, type AIReservation } from "./ai-usage.service.js";
import { AIKeyResolutionError, AIProviderError } from "./utils/AIErrors.js";
import type { AIProviderName } from "./types/provider.types.js";
import type { AIUsageFeature } from "../../constants/ai-usage.constants.js";

export type AICredentialSource = "user_key" | "platform_free_quota";
export type AIUsageModule = "general" | "career-intelligence" | "resume-builder" | "resume-analysis"
  | "cover-letter" | "interview" | "interview-answer" | "interview-evaluation" | "interview-feedback"
  | "recruiter-simulation" | "linkedin-optimizer" | "career-insights" | "evaluation" | "competency" | "question-regenerator";

const features: Record<AIUsageModule, AIUsageFeature> = {
  general: "general", "career-intelligence": "career", "career-insights": "career",
  "resume-builder": "resume", "resume-analysis": "ats", "cover-letter": "coverLetter",
  "linkedin-optimizer": "linkedin", "recruiter-simulation": "recruiter", interview: "interview",
  "interview-answer": "interview", "interview-evaluation": "interview", "interview-feedback": "interview",
  evaluation: "interview", competency: "interview", "question-regenerator": "interview",
};

export interface AIOrchestratorInput {
  userId: string;
  module?: AIUsageModule;
  feature?: AIUsageFeature;
  prompt: string;
  language?: string;
  recruiterMode?: boolean;
  /** Retained for callers during migration. Quotas are always enforced. */
  enforceQuota?: boolean;
}

export interface AIOrchestratorResponse {
  text: string;
  content: string;
  json?: unknown;
  provider: AIProviderName;
  model: string;
  latency: number;
  attempts: number;
  attemptedProviders: AIProviderName[];
  usage: { used: number; limit: number; remaining: number; resetAt: Date };
  credentialSource: AICredentialSource;
}

export async function runAI(data: AIOrchestratorInput): Promise<AIOrchestratorResponse> {
  if (!data.userId?.trim()) throw new Error("Authenticated userId is required for AI requests.");
  if (!data.prompt?.trim() || data.prompt.length > 30000) throw new Error("Invalid AI prompt.");
  const feature = data.feature ?? features[data.module ?? "general"];
  const settings = await getUserAIProviderSettings(data.userId);
  let provider: AIProviderName | undefined;
  let key: string | undefined;
  if (settings.configured) {
    provider = settings.provider;
    if (!provider) throw new AIKeyResolutionError("Invalid AI provider settings.");
    const keys = await resolveUserProviderApiKeys(data.userId);
    key = keys[provider];
    if (!key) throw new AIKeyResolutionError("Unable to decrypt your configured AI provider key.");
  }
  let reservation: AIReservation | undefined;
  let source: AICredentialSource = provider ? "user_key" : "platform_free_quota";
  const started = Date.now();
  async function execute() {
    reservation = source === "user_key"
      ? await assertAIQuota(data.userId, feature)
      : await assertFreeTaskQuota(data.userId);
    if (source === "user_key") {
      if (!provider || !key) throw new AIKeyResolutionError("Missing configured AI key.");
      const adapter = provider === "openai" ? new OpenAIProvider(key)
        : provider === "gemini" ? new GeminiProvider(key)
        : provider === "openrouter" ? new OpenRouterProvider(key)
        : isCompatibleProvider(provider) ? new CompatibleProvider(provider, key) : undefined;
      if (!adapter) throw new AIKeyResolutionError("Unsupported AI provider.");
      const response = await adapter.generate(data.prompt, { apiKey: key });
      return { ...response, attempts: 1, attemptedProviders: [provider] };
    }
    return aiManager.generate(data.prompt);
  }
  async function rollback() {
    if (reservation) {
      await releaseAIQuota(reservation);
      reservation = undefined;
    }
  }
  try {
    let response;
    try {
      response = await execute();
    } catch (error) {
      await rollback();
      // Only confirmed authentication failures may use the platform allowance.
      if (source !== "user_key" || !(error instanceof AIProviderError)
        || error.code !== "AUTHENTICATION_FAILED") throw error;
      source = "platform_free_quota";
      response = await execute();
    }
    if (!reservation) throw new Error("Missing AI reservation.");
    await commitAIUsage(reservation);
    const { used, limit, remaining, resetAt } = reservation;
    reservation = undefined;
    setAICredentialSource(source);
    return { ...response, content: response.text, latency: response.latency ?? Date.now() - started,
      usage: { used, limit, remaining, resetAt }, credentialSource: source };
  } catch (error) {
    await rollback();
    throw error;
  }
}

export const askAI = runAI;
