import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import { randomBytes } from "node:crypto";

const rows = vi.hoisted(() => new Map<string, { provider: string; apiKeyEncrypted: string; apiKeySuffix: string }>());
vi.mock("../src/models/user-ai-provider.model.js", () => ({
  default: {
    findOne: ({ user }: { user: string }) => ({ lean: async () => rows.get(user) ?? null }),
    findOneAndUpdate: async ({ user }: { user: string }, data: { provider: string; apiKeyEncrypted: string; apiKeySuffix: string }) => { rows.set(user, data); },
    deleteOne: async ({ user }: { user: string }) => { rows.delete(user); },
  }
}));
vi.mock("../src/middleware/auth.middleware.js", () => ({
  authMiddleware: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const id = req.header("X-Test-User");
    if (!id) { res.status(401).json({ success: false }); return; }
    req.user = { id, role: "user" };
    next();
  }
}));
import routes from "../src/routes/user-ai-provider.routes.js";
import { resolveUserProviderApiKeys } from "../src/services/user-ai-provider.service.js";

const a = "507f1f77bcf86cd799439011", b = "507f1f77bcf86cd799439022";
let server: ReturnType<ReturnType<typeof express>["listen"]>;
let base: string;
beforeEach(async () => {
  rows.clear();
  vi.stubEnv("AI_USER_SETTINGS_ENCRYPTION_SECRET", randomBytes(32).toString("hex"));
  const app = express(); app.use(express.json()); app.use(routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing address");
  base = "http://127.0.0.1:" + address.port;
});
afterEach(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  vi.unstubAllGlobals(); vi.unstubAllEnvs();
});
async function call(path: string, method: string, user?: string, body?: unknown) {
  const response = await fetch(base + path, { method, headers: {
    "Content-Type": "application/json", ...(user ? { "X-Test-User": user } : {})
  }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json() };
}
describe("AI settings HTTP flow", () => {
  it("authenticates, encrypts, scopes, tests and removes keys", async () => {
    expect((await call("/me", "GET")).status).toBe(401);
    const key = "test-key-for-user-a";
    const saved = await call("/me", "PUT", a, { provider: "openai", apiKey: key });
    expect(saved.status).toBe(200);
    expect(JSON.stringify(saved.body)).not.toContain(key);
    expect(rows.get(a)?.apiKeyEncrypted).not.toContain(key);
    expect((await resolveUserProviderApiKeys(a)).openai).toBe(key);
    expect((await call("/me", "GET", b)).body).toMatchObject({ data: { configured: false } });
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    // Use the service for the outbound check so the local HTTP client stays real.
    const { testUserProviderConnection } = await import("../src/services/user-ai-provider.service.js");
    await testUserProviderConnection(a, "openai");
    expect(fetchMock).toHaveBeenCalledWith("https://api.openai.com/v1/models", expect.objectContaining({
      headers: { Authorization: "Bearer " + key }
    }));
    vi.unstubAllGlobals();
    expect((await call("/me", "DELETE", b)).status).toBe(200);
    expect(rows.has(a)).toBe(true);
    expect((await call("/me", "DELETE", a)).status).toBe(200);
    expect(rows.has(a)).toBe(false);
  });
  it("rejects missing encryption and fails closed on corrupted ciphertext", async () => {
    vi.stubEnv("AI_USER_SETTINGS_ENCRYPTION_SECRET", "");
    expect((await call("/me", "PUT", a, { provider: "gemini", apiKey: "test-key-12345" })).status).toBe(500);
    vi.stubEnv("AI_USER_SETTINGS_ENCRYPTION_SECRET", randomBytes(32).toString("hex"));
    await call("/me", "PUT", a, { provider: "gemini", apiKey: "test-key-12345" });
    const row = rows.get(a); if (!row) throw new Error("Missing row");
    row.apiKeyEncrypted = "v1:bad:bad:bad";
    await expect(resolveUserProviderApiKeys(a)).rejects.toMatchObject({ code: "KEY_RESOLUTION_FAILED" });
  });
});
