import { randomUUID } from "node:crypto";
import Subscription from "../../models/subscription.model.js";
import {
  AI_FEATURE_KEYS, AI_PLAN_LIMITS, type AIUsageFeature, type SubscriptionPlan,
} from "../../constants/ai-usage.constants.js";

export interface AIQuotaState {
  feature: AIUsageFeature;
  used: number;
  limit: number;
  remaining: number;
  resetAt: Date;
}

export interface AIReservation extends AIQuotaState {
  id: string;
  userId: string;
  field: string;
}

export class AIQuotaError extends Error {
  readonly code = "AI_QUOTA_EXCEEDED";
  constructor(readonly feature: AIUsageFeature, readonly limit: number,
    readonly used: number, readonly resetAt: Date) {
    super("Daily AI task limit reached. Try again tomorrow or upgrade your plan.");
  }
}

// UTC provides a consistent calendar day across deployment instances.
function dayBounds(now: Date) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, end: new Date(start.getTime() + 86400000) };
}

function effectivePlan(plan: unknown, status: unknown, trialEnd: Date | undefined,
  expiresAt: Date | undefined, now: Date): SubscriptionPlan {
  if (status !== "active") return "free";
  if (plan === "trial") return trialEnd && trialEnd > now ? "trial" : "free";
  if (plan === "pro" || plan === "pro-monthly" || plan === "pro-yearly") {
    if (!expiresAt || expiresAt <= now) return "free";
    return plan === "pro-yearly" ? plan : "pro-monthly";
  }
  return "free";
}

export async function resetDailyAIUsage(userId: string, now = new Date()): Promise<void> {
  const { start } = dayBounds(now);
  // Reset only an older day. A concurrent reservation for this day cannot be erased.
  const zeros = Object.fromEntries([...Object.values(AI_FEATURE_KEYS), "freeTasksToday", "totalToday"]
    .map(key => [key, 0]));
  await Subscription.updateOne({
    user: userId,
    $or: [{ "usage.lastReset": { $lt: start } }, { "usage.lastReset": null }],
  }, { $set: { usage: { ...zeros, lastReset: now }, aiReservations: [] } });
}

async function reserve(userId: string, feature: AIUsageFeature, platform: boolean): Promise<AIReservation> {
  const now = new Date();
  const { start, end } = dayBounds(now);
  await resetDailyAIUsage(userId, now);

  const sub = await Subscription.findOne({ user: userId }).lean();
  if (!sub) throw new Error("Subscription not found.");
  const plan = effectivePlan(sub.plan, sub.status, sub.trialEnd, sub.expiresAt, now);
  const limit = platform ? 1 : AI_PLAN_LIMITS[plan].daily;
  const field = platform ? "freeTasksToday" : AI_FEATURE_KEYS[feature];
  const counter = platform ? "freeTasksToday" : "totalToday";
  const id = randomUUID();
  // Guard the trusted subscription snapshot and the day as well as the shared counter.
  const updated = await Subscription.findOneAndUpdate({
    user: userId, plan: sub.plan, status: sub.status,
    trialEnd: sub.trialEnd ?? null, expiresAt: sub.expiresAt ?? null,
    "usage.lastReset": { $gte: start, $lt: end },
    $expr: { $lt: [{ $ifNull: ["$usage." + counter, 0] }, limit] },
  }, {
    $inc: platform ? { "usage.freeTasksToday": 1, "usage.totalToday": 1 }
      : { ["usage." + field]: 1, "usage.totalToday": 1 },
    $push: { aiReservations: { id, field } },
  }, { returnDocument: "after" });
  if (!updated) throw new AIQuotaError(feature, limit, limit, end);
  const used = platform ? updated.usage.freeTasksToday : updated.usage.totalToday;
  return { id, userId, field, feature, used, limit, remaining: Math.max(0, limit - used), resetAt: end };
}

export const assertAIQuota = (userId: string, feature: AIUsageFeature) => reserve(userId, feature, false);
export const assertFreeTaskQuota = (userId: string) => reserve(userId, "general", true);

// Only the owner of a pending reservation can finalize it. Repeated calls are no-ops.
export async function commitAIUsage(reservation: AIReservation): Promise<void> {
  await Subscription.updateOne({ user: reservation.userId, aiReservations: { $elemMatch: {
    id: reservation.id, field: reservation.field,
  } } }, { $pull: { aiReservations: { id: reservation.id } } });
}

export async function releaseAIQuota(reservation: AIReservation): Promise<void> {
  const allowed = [...Object.values(AI_FEATURE_KEYS), "freeTasksToday"];
  if (!allowed.includes(reservation.field)) throw new Error("Invalid reservation field.");
  await Subscription.updateOne({ user: reservation.userId, aiReservations: { $elemMatch: {
    id: reservation.id, field: reservation.field,
  } } }, {
    $pull: { aiReservations: { id: reservation.id } },
    $inc: { ["usage." + reservation.field]: -1, "usage.totalToday": -1 },
  });
}
