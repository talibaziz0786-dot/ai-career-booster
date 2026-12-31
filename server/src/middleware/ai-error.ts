import type { Response } from "express";
import { AIProviderError } from "../lib/ai/utils/AIErrors.js";
import { AIQuotaError } from "../lib/ai/ai-usage.service.js";

export function respondToAIError(res: Response, error: unknown): boolean {
  if (error instanceof AIQuotaError) {
    res.status(429).json({ success: false, code: error.code, message: error.message,
      resetAt: error.resetAt, upgradeUrl: "/subscription" });
    return true;
  }
  if (error instanceof AIProviderError) {
    const status = error.status === 429 ? 429 : error.code === "KEY_RESOLUTION_FAILED" ? 500 : 503;
    res.status(status).json({ success: false, code: error.code ?? "AI_PROVIDER_ERROR",
      provider: error.provider,
      message: status === 429 ? "AI provider rate limit reached. Try again later."
        : error.code === "KEY_RESOLUTION_FAILED" ? "Unable to read your AI key. Re-save it in Settings."
        : error.code === "UNAVAILABLE" || error.status === 503
          ? "AI provider is temporarily busy. Please retry in a moment."
          : error.code === "BAD_REQUEST" ? "AI provider rejected the model or request. Check provider settings."
          : "AI provider is unavailable or rejected the request. Check your provider settings." });
    return true;
  }
  return false;
}
