import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHmac } from "node:crypto";
const m = vi.hoisted(() => ({
  findOrder: vi.fn(), updateOrder: vi.fn(), createOrder: vi.fn(), findSub: vi.fn(),
  updateSub: vi.fn(), existingSub: vi.fn(), fetchPayment: vi.fn(), sdkOrder: vi.fn(),
}));
vi.mock("razorpay", () => ({ default: class {
  orders = { create: m.sdkOrder };
  payments = { fetch: m.fetchPayment };
} }));
vi.mock("../src/models/payment-order.model.js", () => ({ default: {
  findOne: m.findOrder, updateOne: m.updateOrder, create: m.createOrder,
} }));
vi.mock("../src/models/subscription.model.js", () => ({ default: {
  findOne: m.findSub, collection: { updateOne: m.updateSub, findOne: m.existingSub },
} }));
import { createPaymentOrder, verifyCheckout, fulfillPayment, verifyHmac } from "../src/services/razorpay.service.js";
const user = "507f1f77bcf86cd799439011";
const order = { _id: "id", user, orderId: "order_123", plan: "pro-monthly", amount: 29900, currency: "INR" };
const secret = "test-only-secret";
const signature = createHmac("sha256", secret).update("order_123|pay_123").digest("hex");
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("RAZORPAY_KEY_ID", "test-id"); vi.stubEnv("RAZORPAY_KEY_SECRET", secret);
  m.findOrder.mockImplementation(() => ({ lean: async () => order }));
  m.fetchPayment.mockResolvedValue({ order_id: "order_123", amount: 29900, currency: "INR", status: "captured" });
  m.updateSub.mockResolvedValue({ matchedCount: 1 });
});
describe("Payment verification", () => {
  it("uses server pricing when creating orders", async () => {
    m.findSub.mockReturnValue({ lean: async () => ({ status: "active", plan: "free" }) });
    m.sdkOrder.mockResolvedValue({ id: "order_123" });
    expect(await createPaymentOrder(user, "pro-monthly")).toMatchObject({ amount: 29900, orderId: "order_123" });
    expect(m.sdkOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 29900, currency: "INR" }));
  });
  it("rejects invalid signatures before fetching or applying payment", async () => {
    expect(verifyHmac("order_123|pay_123", "bad", secret)).toBe(false);
    await expect(verifyCheckout(user, "order_123", "pay_123", "bad")).rejects.toThrow("Invalid payment signature");
    expect(m.fetchPayment).not.toHaveBeenCalled();
    expect(m.updateSub).not.toHaveBeenCalled();
  });
  it("checks ownership and captured amount", async () => {
    m.findOrder.mockImplementationOnce(() => ({ lean: async () => null }));
    await expect(verifyCheckout(user, "order_123", "pay_123", signature)).rejects.toThrow("Order not found");
    expect(m.findOrder).toHaveBeenCalledWith({ user, orderId: "order_123" });
    m.fetchPayment.mockResolvedValue({ order_id: "order_123", amount: 1, currency: "INR", status: "captured" });
    await expect(verifyCheckout(user, "order_123", "pay_123", signature)).rejects.toThrow("not been captured");
    expect(m.updateSub).not.toHaveBeenCalled();
  });
  it("handles repeated captured notifications without extending twice", async () => {
    await fulfillPayment("order_123", "pay_123", user);
    expect(m.updateSub).toHaveBeenCalledWith(expect.objectContaining({ appliedPaymentIds: { $ne: "pay_123" } }), expect.any(Array));
    m.updateSub.mockResolvedValue({ matchedCount: 0 });
    m.existingSub.mockResolvedValue({ user });
    await fulfillPayment("order_123", "pay_123");
    expect(m.updateOrder).toHaveBeenCalledTimes(2);
  });
});
