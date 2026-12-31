import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware.js";
import { createPaymentOrder, verifyCheckout, isPaidPlan, PaymentError, verifyHmac, fulfillPayment } from "../services/razorpay.service.js";
import type { Request } from "express";

function failure(res: Response, error: unknown) {
  const status = error instanceof PaymentError ? error.status : 502;
  res.status(status).json({ success: false, message: error instanceof PaymentError ? error.message : "Payment service unavailable." });
}
export async function createOrder(req: AuthRequest, res: Response) {
  if (!req.user) { res.sendStatus(401); return; }
  if (!isPaidPlan(req.body?.plan)) { res.status(400).json({ success: false, message: "Invalid plan." }); return; }
  try { res.json({ success: true, ...await createPaymentOrder(req.user.id, req.body.plan) }); }
  catch (error) { failure(res, error); }
}
export async function verifyPayment(req: AuthRequest, res: Response) {
  const { orderId, paymentId, signature } = req.body ?? {};
  if (!req.user) { res.sendStatus(401); return; }
  if (typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId)
    || typeof paymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) {
    res.status(400).json({ success: false, message: "Invalid payment details." }); return;
  }
  try { await verifyCheckout(req.user.id, orderId, paymentId, signature); res.json({ success: true }); }
  catch (error) { failure(res, error); }
}
export async function paymentWebhook(req: Request, res: Response) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) { res.sendStatus(503); return; }
  if (!Buffer.isBuffer(req.body) || !verifyHmac(req.body, req.get("X-Razorpay-Signature"), secret)) {
    res.sendStatus(400); return;
  }
  try {
    const event = JSON.parse(req.body.toString("utf8"));
    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      if (typeof payment?.order_id !== "string" || typeof payment?.id !== "string") { res.sendStatus(400); return; }
      await fulfillPayment(payment.order_id, payment.id);
    }
    res.sendStatus(200);
  } catch (error) { failure(res, error); }
}
