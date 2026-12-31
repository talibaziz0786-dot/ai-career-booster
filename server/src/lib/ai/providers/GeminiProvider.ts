import {
  GoogleGenAI,
} from "@google/genai";

import type {
  AIProviderAdapter,
  AIResponse,
  ProviderRequestOptions,
} from "../types/provider.types.js";

import {
  AIProviderError,
  AIRateLimitError,
  AIUnavailableError,
  AIResponseError,
  normalizeAIError,
} from "../utils/AIErrors.js";

const DEFAULT_MODEL =
  "gemini-2.5-flash";

export class GeminiProvider
  implements AIProviderAdapter
{
  readonly name =
    "gemini" as const;

  private readonly apiKey?: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  private resolveApiKey(options?: ProviderRequestOptions): string | undefined {
    return options?.apiKey ?? this.apiKey ?? process.env.GEMINI_API_KEY?.trim();
  }

  async isAvailable(
    options?: ProviderRequestOptions
  ): Promise<boolean> {
    const key = this.resolveApiKey(options);

    return Boolean(
      key &&
      !key.startsWith("YOUR_")
    );
  }

  async generate(
    prompt: string,
    options?: ProviderRequestOptions
  ): Promise<AIResponse> {
    const apiKey = this.resolveApiKey(options);

    if (
      !apiKey ||
      apiKey.startsWith("YOUR_")
    ) {
      throw new AIProviderError(
        "Gemini API key is not configured.",
        this.name,
        401,
        false,
        "NOT_CONFIGURED"
      );
    }

    const model =
      process.env.GEMINI_MODEL?.trim() ||
      DEFAULT_MODEL;

    const startedAt =
      Date.now();

    try {
      const client =
        new GoogleGenAI({ apiKey, httpOptions: { timeout: 35000, retryOptions: { attempts: 1 } } });

      const generate = () => client.models.generateContent(
          {
            model,

            contents: prompt,

            config: {
              responseMimeType:
                "application/json",

              temperature: 0.2,
            },
          }
        );
      let response;
      try {
        response = await generate();
      } catch (error) {
        const status = typeof error === "object" && error !== null && "status" in error
          ? error.status : undefined;
        // Retry one temporary service failure with the same model and key.
        if (status !== 503 && status !== 502 && status !== 500) throw error;
        await new Promise(resolve => setTimeout(resolve, 800));
        response = await generate();
      }

      const latency =
        Date.now() - startedAt;

      const text =
        response.text;

      if (
        typeof text !== "string" ||
        !text.trim()
      ) {
        throw new AIResponseError(
          "Gemini returned an empty response.",
          this.name,
          200
        );
      }

      let json: unknown;

      try {
        json =
          JSON.parse(
            text.trim()
          );
      } catch {
        throw new AIResponseError(
          "Gemini returned invalid JSON.",
          this.name,
          200
        );
      }

      return {
        text: text.trim(),

        json,

        provider: this.name,

        model,

        latency,
      };
    } catch (error) {
      if (
        error instanceof
        AIProviderError
      ) {
        throw error;
      }

      /**
       * @google/genai SDK errors can have
       * status/statusCode/code/message.
       */
      const candidate =
        error as {
          status?: number;
          statusCode?: number;
          code?: number | string;
          message?: string;
        };

      const status =
        typeof candidate.status ===
        "number"
          ? candidate.status
          : typeof candidate.statusCode ===
              "number"
            ? candidate.statusCode
            : undefined;

      const message =
        typeof candidate.message ===
        "string"
          ? candidate.message
          : "Gemini request failed.";

      /**
       * Rate limit.
       */
      if (status === 429) {
        throw new AIRateLimitError(
          "Gemini rate limit or quota limit reached.",
          this.name,
          429
        );
      }

      /**
       * Temporary Google service error.
       */
      if (
        status === 408 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504
      ) {
        throw new AIUnavailableError(
          "Gemini service is temporarily unavailable.",
          this.name,
          status
        );
      }

      /**
       * Authentication.
       */
      if (
        status === 401 || (status === 400 && /API_KEY_INVALID|API key not valid/i.test(message))
      ) {
        throw new AIProviderError(
          "Gemini authentication failed. Check GEMINI_API_KEY.",
          this.name,
          status,
          false,
          "AUTHENTICATION_FAILED"
        );
      }

      /**
       * Invalid model/request.
       */
      if (
        status === 400 ||
        status === 404
      ) {
        throw new AIProviderError(
           "Gemini rejected the request.",
          this.name,
          status,
          false,
          "BAD_REQUEST"
        );
      }

      /**
       * Final safe normalization.
       */
      throw normalizeAIError(
        error,
        this.name
      );
    }
  }
}
