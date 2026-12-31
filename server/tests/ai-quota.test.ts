import { describe, it, expect, beforeEach, vi } from "vitest";

const db = vi.hoisted(() => new Map<string, {
  plan: string; status: string; trialEnd: Date; expiresAt?: Date;
  usage: Record<string, number | Date>; aiReservations: { id: string; field: string }[];
}>());

vi.mock("../src/models/subscription.model.js", () => ({
  default: {
    updateOne: async (filter: { user: string; $or?: unknown; aiReservations?: { $elemMatch: { id: string; field: string } } },
      update: { $set?: { usage: Record<string, number | Date>; aiReservations: [] }; $pull?: { aiReservations: { id: string } }; $inc?: Record<string, number> }) => {
      const row = db.get(filter.user);
      if (!row) return;
      if (update.$set) {
        const start = new Date();
        start.setUTCHours(0, 0, 0, 0);
        if (Number(row.usage.lastReset) < start.getTime()) {
          row.usage = update.$set.usage;
          row.aiReservations = [];
        }
        return;
      }
      const match = filter.aiReservations?.$elemMatch;
      if (!match || !row.aiReservations.some(r => r.id === match.id && r.field === match.field)) return;
      row.aiReservations = row.aiReservations.filter(r => r.id !== update.$pull?.aiReservations.id);
      for (const [path, delta] of Object.entries(update.$inc ?? {})) {
        const key = path.replace("usage.", "");
        row.usage[key] = Number(row.usage[key] ?? 0) + delta;
      }
    },
    findOne: (filter: { user: string }) => ({ lean: async () => {
      const row = db.get(filter.user);
      return row ? structuredClone(row) : null;
    } }),
    findOneAndUpdate: async (filter: { user: string; plan: string; status: string; $expr: { $lt: [ { $ifNull: [string, number] }, number ] } },
      update: { $inc: Record<string, number>; $push: { aiReservations: { id: string; field: string } } }) => {
      const row = db.get(filter.user);
      const [counter, limit] = filter.$expr.$lt;
      if (!row || row.plan !== filter.plan || row.status !== filter.status ||
        Number(row.usage[counter.$ifNull[0].replace("$usage.", "")] ?? 0) >= limit) return null;
      for (const [path, delta] of Object.entries(update.$inc)) {
        const key = path.replace("usage.", "");
        row.usage[key] = Number(row.usage[key] ?? 0) + delta;
      }
      row.aiReservations.push(update.$push.aiReservations);
      return structuredClone(row);
    }
  }
}));

import { assertAIQuota, assertFreeTaskQuota, commitAIUsage, releaseAIQuota } from "../src/lib/ai/ai-usage.service.js";

function user(id: string, plan = "free", lastReset = new Date()) {
  db.set(id, { plan, status: "active", trialEnd: new Date(Date.now() + 86400000),
    expiresAt: new Date(Date.now() + 86400000), usage: { lastReset, totalToday: 0, freeTasksToday: 0 }, aiReservations: [] });
}
beforeEach(() => db.clear());

describe("AI quota reservations", () => {
  it("allows only one concurrent platform task", async () => {
    user("a");
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => assertFreeTaskQuota("a")));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(db.get("a")?.usage.freeTasksToday).toBe(1);
  });
  it("enforces shared plan limits across features", async () => {
    user("a");
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => assertAIQuota("a", i % 2 ? "ats" : "resume")));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(10);
    expect(db.get("a")?.usage.totalToday).toBe(10);
  });
  it("releases only its own reservation, once", async () => {
    user("a");
    const first = await assertAIQuota("a", "ats");
    const second = await assertAIQuota("a", "ats");
    await releaseAIQuota(first);
    await releaseAIQuota(first);
    await commitAIUsage(second);
    await releaseAIQuota(second);
    await commitAIUsage(second);
    expect(db.get("a")?.usage.atsToday).toBe(1);
    expect(db.get("a")?.usage.totalToday).toBe(1);
  });
  it("isolates users and rejects forged ownership", async () => {
    user("a"); user("b");
    const a = await assertFreeTaskQuota("a");
    await assertFreeTaskQuota("b");
    await releaseAIQuota({ ...a, userId: "b" });
    expect(db.get("b")?.usage.freeTasksToday).toBe(1);
    await releaseAIQuota(a);
    expect(db.get("a")?.usage.freeTasksToday).toBe(0);
  });
  it("resets a previous day without letting old releases change the new day", async () => {
    user("a", "free", new Date(Date.now() - 86400000));
    const current = await assertFreeTaskQuota("a");
    await releaseAIQuota({ ...current, id: "old" });
    expect(db.get("a")?.usage.freeTasksToday).toBe(1);
  });
  it("uses trusted active, unexpired plan data", async () => {
    user("a", "pro-monthly");
    db.get("a")!.expiresAt = new Date(0);
    expect((await assertAIQuota("a", "general")).limit).toBe(10);
    user("b", "pro-yearly");
    expect((await assertAIQuota("b", "general")).limit).toBe(150);
  });
});
