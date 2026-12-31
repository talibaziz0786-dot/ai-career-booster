import { Router } from "express";

import { authMiddleware } from "../middleware/auth.middleware.js";

import {
  claimAdReward,
  getAdRewardStatus,
} from "../controllers/ad-reward.controller.js";

const router = Router();

/* ============================================================
   Ad Reward (disabled until real integration)
============================================================ */

router.get(
  "/status",
  authMiddleware,
  getAdRewardStatus
);

router.post(
  "/claim",
  authMiddleware,
  claimAdReward
);

export default router;