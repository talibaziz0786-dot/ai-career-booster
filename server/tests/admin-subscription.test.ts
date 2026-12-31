import { describe, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({ update: vi.fn(), log: vi.fn() }));
vi.mock("../src/models/subscription.model.js", () => ({ default: { findByIdAndUpdate: m.update } }));
vi.mock("../src/middleware/admin.middleware.js", () => ({ logAdminAction: m.log }));
import { updateSubscriptionPlan } from "../src/controllers/admin/subscriptions.controller.js";
import type { Request, Response } from "express";
function response() {
  const r = { status: vi.fn(), json: vi.fn() };
  r.status.mockReturnValue(r);
  return r;
}
describe("Admin subscription updates", () => {
  it("rejects unknown plans", async () => {
    const r = response();
    await updateSubscriptionPlan({ params: { id: "507f1f77bcf86cd799439011" }, body: { plan: "invalid" } } as unknown as Request, r as unknown as Response);
    expect(r.status).toHaveBeenCalledWith(400);
    expect(m.update).not.toHaveBeenCalled();
  });
  it("sets paid expiry from the server clock", async () => {
    const r = response(); m.update.mockResolvedValue({ plan: "pro-monthly" });
    await updateSubscriptionPlan({ params: { id: "507f1f77bcf86cd799439011" }, body: { plan: "pro-monthly", expiresAt: "2099-01-01" } } as unknown as Request, r as unknown as Response);
    expect(m.update).toHaveBeenCalledWith("507f1f77bcf86cd799439011",
      { $set: { plan: "pro-monthly", expiresAt: expect.any(Date) } }, expect.objectContaining({ runValidators: true }));
  });
});
