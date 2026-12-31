import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

// This smoke test always uses a dedicated local database.
process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
process.env.AI_USER_SETTINGS_ENCRYPTION_SECRET = randomBytes(32).toString("hex");
const { default: app } = await import("../dist/app.js");
const { default: User } = await import("../dist/models/user.model.js");
const { default: Subscription } = await import("../dist/models/subscription.model.js");
const { default: Settings } = await import("../dist/models/user-ai-provider.model.js");
const { default: PaymentOrder } = await import("../dist/models/payment-order.model.js");
const { applyCapturedOrder } = await import("../dist/services/razorpay.service.js");
const { assertFreeTaskQuota, assertAIQuota, releaseAIQuota, commitAIUsage } = await import("../dist/lib/ai/ai-usage.service.js");
const ids = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
let server;
try {
  await mongoose.connect("mongodb://127.0.0.1:27017/careerboost_test", { serverSelectionTimeoutMS: 5000 });
  await User.create(ids.map(id => ({ _id: id, name: "Smoke Test", email: id + "@example.invalid", password: "test-password-only" })));
  await Subscription.create(ids.map(user => ({ user, plan: "free", status: "active" })));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/settings/ai-provider";
  const token = id => jwt.sign({ userId: String(id) }, process.env.JWT_ACCESS_SECRET, { expiresIn: "5m" });
  const request = (id, method, body) => fetch(base + "/me", { method,
    headers: { Authorization: "Bearer " + token(id), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined });
  const saved = await request(ids[0], "PUT", { provider: "openai", apiKey: "test-only-key-12345" });
  assert.equal(saved.status, 200);
  assert(!JSON.stringify(await saved.json()).includes("test-only-key-12345"));
  const other = await request(ids[1], "GET");
  assert.equal((await other.json()).data.configured, false);
  assert.equal((await request(ids[0], "DELETE")).status, 200);
  const free = await Promise.allSettled(Array.from({ length: 15 }, () => assertFreeTaskQuota(String(ids[0]))));
  assert.equal(free.filter(r => r.status === "fulfilled").length, 1);
  const owned = free.find(r => r.status === "fulfilled").value;
  await releaseAIQuota(owned);
  const next = await assertFreeTaskQuota(String(ids[0]));
  await releaseAIQuota(owned);
  await commitAIUsage(next);
  await releaseAIQuota(next);
  const paid = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => assertAIQuota(String(ids[1]), i % 2 ? "ats" : "resume")));
  assert.equal(paid.filter(r => r.status === "fulfilled").length, 10);
  await Promise.all(paid.filter(r => r.status === "fulfilled").map(r => releaseAIQuota(r.value)));
  const row = await Subscription.findOne({ user: ids[1] }).lean();
  assert.equal(row.usage.totalToday, 0);
  const order = await PaymentOrder.create({ user: ids[1], orderId: "order_" + ids[1], plan: "pro-monthly", amount: 29900, currency: "INR" });
  await Promise.all(Array.from({ length: 8 }, () => applyCapturedOrder(order.toObject(), "pay_" + ids[1])));
  const paidOnce = await Subscription.findOne({ user: ids[1] }).lean();
  assert.equal(paidOnce.plan, "pro-monthly");
  await applyCapturedOrder(order.toObject(), "pay_" + ids[1]);
  const replay = await Subscription.findOne({ user: ids[1] }).lean();
  assert.equal(+replay.expiresAt, +paidOnce.expiresAt);
  console.log("Local MongoDB smoke: settings isolation, quota concurrency, rollback and payment replay passed.");
} finally {
  if (mongoose.connection.readyState === 1) {
    await Promise.all([User.deleteMany({ _id: { $in: ids } }), Subscription.deleteMany({ user: { $in: ids } }), Settings.deleteMany({ user: { $in: ids } }), PaymentOrder.deleteMany({ user: { $in: ids } })]);
    await mongoose.disconnect();
  }
  if (server) await new Promise(resolve => server.close(resolve));
}
