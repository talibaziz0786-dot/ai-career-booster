import Razorpay from "razorpay";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { SUBSCRIPTION_PLANS } from "../constants/subscriptionPlans.js";
import PaymentOrder from "../models/payment-order.model.js";
import Subscription from "../models/subscription.model.js";

export type PaidPlan = "pro-monthly" | "pro-yearly";
export function isPaidPlan(value: unknown): value is PaidPlan {
  return value === "pro-monthly" || value === "pro-yearly";
}
export class PaymentError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
function client() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) throw new PaymentError("Payments are not configured.", 503);
  return new Razorpay({ key_id, key_secret });
}
export function verifyHmac(data: string | Buffer, signature: unknown, secret: string): boolean {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(data).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
function planDetails(plan: PaidPlan) {
  return plan === "pro-monthly" ? SUBSCRIPTION_PLANS.PRO_MONTHLY : SUBSCRIPTION_PLANS.PRO_YEARLY;
}
export async function createPaymentOrder(userId: string, plan: PaidPlan) {
  const subscription = await Subscription.findOne({ user: userId }).lean();
  if (!subscription) throw new PaymentError("Subscription not found.", 404);
  if (subscription.status === "active" && subscription.expiresAt && subscription.expiresAt > new Date()
    && subscription.plan !== plan && isPaidPlan(subscription.plan)) {
    throw new PaymentError("Your current paid plan is still active.", 409);
  }
  const details = planDetails(plan);
  const amount = details.price * 100;
  const order = await client().orders.create({ amount, currency: "INR", receipt: randomUUID() });
  await PaymentOrder.create({ user: userId, orderId: order.id, plan, amount, currency: "INR" });
  return { orderId: order.id, amount, currency: "INR", keyId: process.env.RAZORPAY_KEY_ID };
}

export async function fulfillPayment(orderId: string, paymentId: string, userId?: string) {
  const order = await PaymentOrder.findOne({ orderId, ...(userId ? { user: userId } : {}) }).lean();
  if (!order) throw new PaymentError("Order not found.", 404);
  const payment = await client().payments.fetch(paymentId);
  if (payment.order_id !== order.orderId || Number(payment.amount) !== order.amount
    || payment.currency !== order.currency || payment.status !== "captured") {
    throw new PaymentError("Payment has not been captured for this order.", 409);
  }
  await applyCapturedOrder(order, paymentId);
}

// Called only after the gateway confirms capture and order ownership.
export async function applyCapturedOrder(order: { _id: Types.ObjectId; user: Types.ObjectId; orderId: string; plan: string; amount: number; currency: string }, paymentId: string) {
  const orderId = order.orderId;
  if (!isPaidPlan(order.plan)) throw new PaymentError("Invalid order plan.");
  const days = planDetails(order.plan).durationDays;
  const now = new Date();
  // Payment IDs are retained to make callback and webhook retries idempotent.
  const updated = await Subscription.collection.updateOne({
    user: new Types.ObjectId(String(order.user)), appliedPaymentIds: { $ne: paymentId },
    $or: [
      { plan: order.plan }, { status: { $ne: "active" } },
      { expiresAt: { $lte: now } }, { expiresAt: null },
      { plan: { $nin: ["pro-monthly", "pro-yearly"] } },
    ],
  }, [{ $set: {
    plan: order.plan, status: "active", razorpayOrderId: orderId, razorpayPaymentId: paymentId,
    amountPaid: order.amount / 100, currency: order.currency, paymentDate: now,
    expiresAt: { $add: [{ $cond: [
      { $and: [{ $eq: ["$status", "active"] }, { $eq: ["$plan", order.plan] }, { $gt: ["$expiresAt", now] }] },
      "$expiresAt", now,
    ] }, days * 86400000] },
    appliedPaymentIds: { $concatArrays: [{ $ifNull: ["$appliedPaymentIds", []] }, [paymentId]] },
  } }]);
  if (!updated.matchedCount) {
    const existing = await Subscription.collection.findOne({ user: new Types.ObjectId(String(order.user)), appliedPaymentIds: paymentId });
    if (!existing) throw new PaymentError("Payment requires subscription reconciliation.", 409);
  }
  await PaymentOrder.updateOne({ _id: order._id }, { $set: { status: "paid", paymentId } });
}
export async function verifyCheckout(userId: string, orderId: string, paymentId: string, signature: unknown) {
  const order = await PaymentOrder.findOne({ user: userId, orderId }).lean();
  if (!order) throw new PaymentError("Order not found.", 404);
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) throw new PaymentError("Payments are not configured.", 503);
  if (!verifyHmac(order.orderId + "|" + paymentId, signature, secret)) throw new PaymentError("Invalid payment signature.");
  await fulfillPayment(order.orderId, paymentId, userId);
}
