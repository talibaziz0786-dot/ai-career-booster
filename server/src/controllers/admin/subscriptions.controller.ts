import { Request, Response } from "express";
import { logAdminAction } from "../../middleware/admin.middleware.js";
import Subscription from "../../models/subscription.model.js";
import { SUBSCRIPTION_PLANS } from "../../constants/ai-usage.constants.js";
import { isValidObjectId } from "mongoose";

export const getAllSubscriptions = async (req: Request, res: Response): Promise<void> => {
  try {
    const subscriptions = await Subscription.find().populate("user", "name email").sort({ createdAt: -1 });
    await logAdminAction(req, "settings_updated", "subscriptions", "Viewed all subscriptions");
    res.json({ success: true, data: subscriptions });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch subscriptions" });
  }
};

export const updateSubscriptionPlan = async (req: Request, res: Response): Promise<void> => {
  try {
    const idParam = req.params.id;
    const id = Array.isArray(idParam) ? idParam[0] : idParam;
    const { plan, status } = req.body;
    if (!isValidObjectId(id) || (!plan && !status) ||
      (plan !== undefined && !SUBSCRIPTION_PLANS.some(p => p === plan)) ||
      (status !== undefined && !["active", "expired", "cancelled"].includes(status))) {
      res.status(400).json({ success: false, message: "Invalid subscription update." });
      return;
    }
    const now = Date.now();
    const expiry = plan === "pro-monthly" ? new Date(now + 30 * 86400000)
      : plan === "pro-yearly" ? new Date(now + 365 * 86400000) : null;

    const sub = await Subscription.findByIdAndUpdate(
      id,
      { $set: { ...(plan && { plan, expiresAt: expiry }), ...(status && { status }),
        ...(plan === "trial" && { trialStart: new Date(now), trialEnd: new Date(now + 3 * 86400000) }) } },
      { returnDocument: "after", runValidators: true }
    );
    if (!sub) { res.status(404).json({ success: false, message: "Subscription not found." }); return; }

    await logAdminAction(req, "plan_upgraded", id || "plan", `Updated subscription plan to ${plan || 'new status'}`);
    res.json({ success: true, message: "Plan updated successfully", data: sub });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to update plan" });
  }
};
