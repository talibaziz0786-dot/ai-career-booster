import { Router } from "express";

import {
  getMySubscription,
  startTrial,
  cancelSubscription,
} from "../controllers/subscription.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

router.get(
  "/me",
  authMiddleware,
  getMySubscription
);

router.post(
  "/trial",
  authMiddleware,
  startTrial
);

router.put("/upgrade", authMiddleware, (_req, res) => {
  res.status(503).json({ success: false, message: "Upgrade requires a verified payment." });
});

router.put(
  "/cancel",
  authMiddleware,
  cancelSubscription
);

router.put("/reset-usage", authMiddleware, (_req, res) => {
  res.status(403).json({ success: false, message: "Usage resets automatically each day." });
});

export default router;
