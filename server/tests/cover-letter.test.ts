import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
const m = vi.hoisted(() => ({ ask: vi.fn(), create: vi.fn(), findOne: vi.fn() }));
vi.mock("../src/middleware/auth.middleware.js", () => ({
  authMiddleware: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.user = { id: "507f1f77bcf86cd799439011", role: "user" }; next();
  }
}));
vi.mock("../src/lib/ai/ai-orchestrator.js", () => ({ askAI: m.ask }));
vi.mock("../src/models/cover-letter.model.js", () => ({ default: { create: m.create, findOne: m.findOne } }));
import routes from "../src/routes/cover-letter.routes.js";
let server: ReturnType<ReturnType<typeof express>["listen"]>;
let url: string;
beforeEach(async () => {
  const app = express(); app.use(express.json()); app.use(routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const addr = server.address(); if (!addr || typeof addr === "string") throw new Error("Missing address");
  url = "http://127.0.0.1:" + addr.port;
});
afterEach(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
describe("Cover letter generation", () => {
  it("exports owned letters to PDF and DOCX", async () => {
    m.findOne.mockReturnValue({ lean: async () => ({ result: {
      greeting: "Hello", introduction: "Intro", body: "Body", closing: "Regards", signature: "Test"
    } }) });
    for (const [format, magic] of [["pdf", "%PDF"], ["docx", "PK"]]) {
      const response = await fetch(url + "/507f1f77bcf86cd799439011/" + format);
      expect(response.status).toBe(200);
      expect(Buffer.from(await response.arrayBuffer()).subarray(0, magic.length).toString()).toBe(magic);
      expect(m.findOne).toHaveBeenCalledWith({ _id: "507f1f77bcf86cd799439011", user: "507f1f77bcf86cd799439011" });
    }
  });
  it("validates inputs and stores the generated result for the authenticated user", async () => {
    const result = { title: "Application", greeting: "Hello", introduction: "Intro", body: "Body",
      closing: "Regards", signature: "Test", recruiterScore: 80, atsKeywords: [], improvements: [] };
    m.ask.mockResolvedValue({ json: result }); m.create.mockResolvedValue({ id: "test-id" });
    const post = (data: unknown) => fetch(url + "/generate", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
    expect((await post({})).status).toBe(400);
    const response = await post({ fullName: "Test", companyName: "Company", jobTitle: "Engineer",
      hiringManager: "", experience: "Developer", skills: ["TS"], projects: [], achievements: [],
      tone: "professional", language: "english" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: "test-id", data: result });
    expect(m.ask).toHaveBeenCalledWith(expect.objectContaining({ module: "cover-letter" }));
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ user: "507f1f77bcf86cd799439011" }));
  });
});
