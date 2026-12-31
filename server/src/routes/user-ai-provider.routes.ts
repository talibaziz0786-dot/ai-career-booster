import { Router, type NextFunction, type Request, type Response } from "express";

import {
  getMyAIProviderSettings,
  saveMyAIProviderSettings,
  removeMyAIProviderSettings,
  testMyAIProviderConnection,
} from "../controllers/user-ai-provider.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

import {
  aiSettingsWriteRateLimiter,
  aiSettingsTestRateLimiter,
} from "../utils/rate-limiter.js";

/* ============================================================
   Rate limiter scoped to per-user AI provider settings
============================================================ */

function rateLimitMiddleware(
  limiter: { consume(key: string): { allowed: boolean; remaining: number; resetAt: number } }
) {
  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    const key = `rl:${req.user?.id ?? req.ip ?? "anonymous"}`;
    const result = limiter.consume(key);

    res.setHeader("RateLimit-Remaining", String(result.remaining));

    if (!result.allowed) {
      res.status(429).json({
        success: false,
        message: "Too many requests. Please try again later.",
      });
      return;
    }

    next();
  };
}

const router = Router();

/* ============================================================
   Per-user AI Provider Settings
============================================================ */

router.get(
  "/me",
  authMiddleware,
  getMyAIProviderSettings
);

router.put(
  "/me",
  authMiddleware,
  rateLimitMiddleware(aiSettingsWriteRateLimiter),
  saveMyAIProviderSettings
);

router.delete(
  "/me",
  authMiddleware,
  rateLimitMiddleware(aiSettingsWriteRateLimiter),
  removeMyAIProviderSettings
);

router.post(
  "/test",
  authMiddleware,
  rateLimitMiddleware(aiSettingsTestRateLimiter),
  testMyAIProviderConnection
);

export default router;