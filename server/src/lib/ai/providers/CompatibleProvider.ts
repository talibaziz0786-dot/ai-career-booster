import type { AIProviderAdapter, ProviderRequestOptions } from "../types/provider.types.js";
import { aiHttp } from "../utils/AIHttpClient.js";
import { AIProviderError, AIRateLimitError, AIResponseError, normalizeAIError } from "../utils/AIErrors.js";
import { COMPATIBLE_PROVIDERS, type CompatibleProviderName } from "./provider-catalog.js";

export class CompatibleProvider implements AIProviderAdapter {
  constructor(readonly name: CompatibleProviderName, private readonly key: string) {}
  async isAvailable(options?: ProviderRequestOptions) { return Boolean(options?.apiKey ?? this.key); }
  async generate(prompt: string, options?: ProviderRequestOptions) {
    const config = COMPATIBLE_PROVIDERS[this.name];
    const key = options?.apiKey ?? this.key;
    if (!key) throw new AIProviderError("API key is required.", this.name, 401, false, "NOT_CONFIGURED");
    const model = process.env[this.name.toUpperCase() + "_MODEL"]?.trim() || config.model;
    const started = Date.now();
    try {
      const response = await aiHttp.post(config.url + "/chat/completions", {
        model, messages: [
          { role: "system", content: "Return valid JSON only, without markdown fences." },
          { role: "user", content: prompt },
        ], response_format: { type: "json_object" },
      }, { headers: { Authorization: "Bearer " + key } });
      if (response.status === 401) throw new AIProviderError("Provider rejected the key.", this.name, 401, false, "AUTHENTICATION_FAILED");
      if (response.status === 429) throw new AIRateLimitError("Provider rate limit reached.", this.name);
      if (response.status < 200 || response.status >= 300) throw new AIProviderError("Provider request failed.", this.name, response.status);
      const text = response.data?.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim()) throw new AIResponseError("Empty provider response.", this.name);
      let json: unknown;
      try { json = JSON.parse(text); } catch { throw new AIResponseError("Invalid provider JSON.", this.name); }
      return { text, json, provider: this.name, model, latency: Date.now() - started };
    } catch (error) { throw normalizeAIError(error, this.name); }
  }
}
