import type { Request, Response } from "express";

/**
 * Ad Reward Controller
 *
 * NOTE: No real rewarded-ad integration is configured in this project.
 * This endpoint is intentionally disabled until a verified ad provider
 * callback/verification is implemented. Frontend-only "ad watched" flags
 * are never trusted for quota unlocks.
 */

export const claimAdReward = async (
  _req: Request,
  res: Response
): Promise<void> => {
  res.status(503).json({
    success: false,
    message:
      "Rewarded ad integration is not available. Please subscribe to a paid plan for additional AI tasks.",
    code: "AD_INTEGRATION_NOT_AVAILABLE",
  });
};

export const getAdRewardStatus = async (
  _req: Request,
  res: Response
): Promise<void> => {
  res.status(200).json({
    success: true,
    available: false,
    message:
      "Rewarded ad integration is not configured. Use the subscription page to upgrade.",
  });
};