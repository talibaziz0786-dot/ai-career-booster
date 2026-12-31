export const AI_PROVIDERS = ["openai", "gemini", "openrouter", "groq", "mistral", "deepseek", "xai", "cerebras", "fireworks", "sambanova"] as const;
export const COMPATIBLE_PROVIDERS = {
  groq: { url: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-20b", modelsPath: "/models" },
  mistral: { url: "https://api.mistral.ai/v1", model: "mistral-small-latest", modelsPath: "/models" },
  deepseek: { url: "https://api.deepseek.com", model: "deepseek-flash", modelsPath: "/models" },
  xai: { url: "https://api.x.ai/v1", model: "grok-4.7", modelsPath: "/models" },
  cerebras: { url: "https://api.cerebras.ai/v1", model: "gpt-oss-120b", modelsPath: "/models" },
  fireworks: { url: "https://api.fireworks.ai/inference/v1", model: "accounts/fireworks/models/llama-v3p1-8b-instruct", modelsPath: "/models" },
  sambanova: { url: "https://api.sambanova.ai/v1", model: "gpt-oss-120b", modelsPath: "/models" },
} as const;
export type CompatibleProviderName = keyof typeof COMPATIBLE_PROVIDERS;
export function isCompatibleProvider(value: string): value is CompatibleProviderName {
  return Object.hasOwn(COMPATIBLE_PROVIDERS, value);
}
