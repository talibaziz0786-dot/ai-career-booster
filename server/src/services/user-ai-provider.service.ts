import { AI_PROVIDERS, COMPATIBLE_PROVIDERS, isCompatibleProvider } from "../lib/ai/providers/provider-catalog.js";
import { isValidObjectId } from "mongoose";

import { AIKeyResolutionError } from "../lib/ai/utils/AIErrors.js";
import { AIProviderError } from "../lib/ai/utils/AIErrors.js";
import { GeminiProvider } from "../lib/ai/providers/GeminiProvider.js";
import { decrypt, encrypt } from "../lib/encryption.js";



import UserAIProviderSettings, {
  type UserAIProvider,
} from "../models/user-ai-provider.model.js";

/* ============================================================
   Limits
============================================================ */

const MIN_API_KEY_LENGTH = 10;
const MAX_API_KEY_LENGTH = 4096;

const SUPPORTED_PROVIDERS: readonly UserAIProvider[] = AI_PROVIDERS;

/* ============================================================
   Errors
============================================================ */

export class AIProviderSettingsError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = "AIProviderSettingsError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/* ============================================================
   Public state shape (never contains the raw API key)
============================================================ */

export interface UserAIProviderState {
  configured: boolean;
  provider?: UserAIProvider;
  maskedSuffix?: string;
  updatedAt?: Date;
}

/* ============================================================
   Helpers
============================================================ */

export function isSupportedProvider(value: unknown): value is UserAIProvider {
  return (
    typeof value === "string" &&
    SUPPORTED_PROVIDERS.includes(value as UserAIProvider)
  );
}

function maskApiKey(apiKey: string): string | undefined {
  if (!apiKey || apiKey.length < 8) {
    return undefined;
  }

  return `••••••••${apiKey.slice(-4)}`;
}

/* ============================================================
   Read
============================================================ */

export async function getUserAIProviderSettings(
  userId: string
): Promise<UserAIProviderState> {
  if (!isValidObjectId(userId)) {
    throw new AIProviderSettingsError("Invalid user identifier.", 400);
  }

  const doc = await UserAIProviderSettings.findOne({
    user: userId,
  }).lean();

  if (!doc) {
    return { configured: false };
  }

  return {
    configured: true,
    provider: doc.provider,
    maskedSuffix: doc.apiKeySuffix?.slice(-4),
    updatedAt: doc.updatedAt,
  };
}

/*
 * Safe variant that never throws for invalid/missing user ids.
 * Returns { configured: false } when the user cannot be resolved.
 * Used by the AI orchestrator to decide credential source.
 */
/* ============================================================
   Save / upsert
============================================================ */

export async function saveUserAIProviderSettings(
  userId: string,
  payload: { provider: unknown; apiKey: unknown }
): Promise<UserAIProviderState> {
  if (!isValidObjectId(userId)) {
    throw new AIProviderSettingsError("Invalid user identifier.", 400);
  }

  if (!isSupportedProvider(payload.provider)) {
    throw new AIProviderSettingsError(
      "Unsupported AI provider.",
      400
    );
  }

  const apiKey =
    typeof payload.apiKey === "string" ? payload.apiKey.trim() : "";

  if (apiKey.length === 0) {
    throw new AIProviderSettingsError("API key is required.", 400);
  }

  if (apiKey.length < MIN_API_KEY_LENGTH) {
    throw new AIProviderSettingsError(
      "API key appears to be too short. Please paste the full provider API key.",
      400
    );
  }

  if (apiKey.length > MAX_API_KEY_LENGTH) {
    throw new AIProviderSettingsError(
      "API key is too long.",
      400
    );
  }

  /*
   * Encrypt before persisting so a missing/invalid encryption secret
   * fails fast instead of silently storing plaintext.
   */
  const encrypted = encrypt(apiKey);

  await UserAIProviderSettings.findOneAndUpdate(
    { user: userId },
    {
      user: userId,
      provider: payload.provider,
      apiKeyEncrypted: encrypted,
      apiKeySuffix: apiKey.slice(-4),
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    }
  );

  return {
    configured: true,
    provider: payload.provider,
    maskedSuffix: maskApiKey(apiKey),
  };
}

/* ============================================================
   Remove
============================================================ */

export async function removeUserAIProviderSettings(
  userId: string
): Promise<void> {
  if (!isValidObjectId(userId)) {
    throw new AIProviderSettingsError("Invalid user identifier.", 400);
  }

  await UserAIProviderSettings.deleteOne({ user: userId });
}

/* ============================================================
   Resolve decrypted key for AI dispatch (request context only)
============================================================ */

export async function resolveUserProviderApiKeys(
  userId: string
): Promise<Partial<Record<UserAIProvider, string>>> {
  const keys: Partial<Record<UserAIProvider, string>> = {};

  if (!isValidObjectId(userId)) {
    return keys;
  }

  const doc = await UserAIProviderSettings.findOne({
    user: userId,
  }).lean();

  if (!doc) {
    return keys;
  }

  try {
    keys[doc.provider] = decrypt(doc.apiKeyEncrypted);
  } catch {
    throw new AIKeyResolutionError("Unable to decrypt your configured AI provider key.");
  }

  return keys;
}

/* ============================================================
   Connection test (decrypted key lives only in this call's scope)
============================================================ */

export async function testUserProviderConnection(
  userId: string,
  provider: UserAIProvider
): Promise<void> {
  const doc = await UserAIProviderSettings.findOne({
    user: userId,
  }).lean();

  if (!doc || doc.provider !== provider) {
    throw new AIProviderSettingsError(
      `No API key configured for ${provider}.`,
      400
    );
  }

  /*
   * Decrypt only for this request. The plaintext key never leaves
   * this function scope and is never logged or returned.
   */
  const apiKey = decrypt(doc.apiKeyEncrypted);

  if (provider === "gemini") {
    try {
      await new GeminiProvider(apiKey).generate('Return JSON: {"ok":true}');
      return;
    } catch (error) {
      if (error instanceof AIProviderError) {
        if (error.status === 429) throw new AIProviderSettingsError("Gemini quota or rate limit reached.", 429);
        if (error.code === "AUTHENTICATION_FAILED") throw new AIProviderSettingsError("Gemini rejected the API key.", 400);
        if (error.code === "BAD_REQUEST") throw new AIProviderSettingsError("Gemini rejected the configured model. Check GEMINI_MODEL.", 502);
      }
      throw new AIProviderSettingsError("Gemini generation is temporarily unavailable. Try again later.", 503);
    }
  }

  const url = isCompatibleProvider(provider) ? COMPATIBLE_PROVIDERS[provider].url + COMPATIBLE_PROVIDERS[provider].modelsPath
    : provider === "openai" ? "https://api.openai.com/v1/models"
    : "https://openrouter.ai/api/v1/key";
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
  let response: globalThis.Response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
  } catch {
    throw new AIProviderSettingsError("Provider connection timed out or is unavailable.", 503);
  }
  if (!response.ok) {
    if (response.status === 401) throw new AIProviderSettingsError("Provider rejected the API key.", 400);
    if (response.status === 429) throw new AIProviderSettingsError("Provider rate limit reached. Try again later.", 429);
    throw new AIProviderSettingsError("Provider connection could not be verified.", 502);
  }
}
