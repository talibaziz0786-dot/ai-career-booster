export type AIProviderName =
  | "openai"
  | "gemini"
  | "openrouter"
  | "groq" | "mistral" | "deepseek" | "xai" | "cerebras" | "fireworks" | "sambanova";

export type AIProvider =
  AIProviderName;

export interface AIResponse {
  text: string;

  json?: unknown;

  provider:
    AIProviderName;

  model: string;

  latency: number;

  tokensUsed?: number;
}

export interface ProviderRequestOptions {
  apiKey?: string;
}

export interface AIProviderAdapter {
  readonly name:
    AIProviderName;

  isAvailable(
    options?: ProviderRequestOptions
  ): Promise<boolean>;

  generate(
    prompt: string,
    options?: ProviderRequestOptions
  ): Promise<AIResponse>;
}

export interface AIManagerResult
  extends AIResponse {
  attempts: number;

  attemptedProviders:
    AIProviderName[];
}
