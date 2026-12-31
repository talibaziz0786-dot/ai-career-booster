import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const mocks = vi.hoisted(() => ({
  settings: vi.fn(), keys: vi.fn(), reserve: vi.fn(), free: vi.fn(),
  commit: vi.fn(), release: vi.fn(), platform: vi.fn(), post: vi.fn(), gemini: vi.fn(),
  geminiKeys: [] as string[],
}));
vi.mock("../src/services/user-ai-provider.service.js", () => ({
  getUserAIProviderSettings: mocks.settings, resolveUserProviderApiKeys: mocks.keys,
}));
vi.mock("../src/lib/ai/ai-usage.service.js", () => ({
  assertAIQuota: mocks.reserve, assertFreeTaskQuota: mocks.free,
  commitAIUsage: mocks.commit, releaseAIQuota: mocks.release,
}));
vi.mock("../src/lib/ai/ai-engine.js", () => ({ aiManager: { generate: mocks.platform } }));
vi.mock("../src/lib/ai/utils/AIHttpClient.js", () => ({ aiHttp: { post: mocks.post } }));
vi.mock("@google/genai", () => ({ GoogleGenAI: class {
  models = { generateContent: mocks.gemini };
  constructor(options: { apiKey: string }) { mocks.geminiKeys.push(options.apiKey); }
} }));
import { runAI, type AIUsageModule } from "../src/lib/ai/ai-orchestrator.js";

const reservation = { id: "r", userId: "a", field: "generalToday", feature: "general",
  used: 1, limit: 10, remaining: 9, resetAt: new Date() };
afterEach(() => vi.unstubAllEnvs());
beforeEach(() => {
  vi.resetAllMocks(); mocks.geminiKeys.length = 0;
  mocks.settings.mockResolvedValue({ configured: true, provider: "openai" });
  mocks.keys.mockResolvedValue({ openai: "user-a-key" });
  mocks.reserve.mockResolvedValue(reservation); mocks.free.mockResolvedValue(reservation);
  mocks.commit.mockResolvedValue(undefined); mocks.release.mockResolvedValue(undefined);
  mocks.post.mockResolvedValue({ status: 200, data: { choices: [{ message: { content: '{"ok":true}' } }] } });
  mocks.gemini.mockResolvedValue({ text: '{"ok":true}' });
  mocks.platform.mockResolvedValue({ text: '{"ok":true}', json: { ok: true }, provider: "openai",
    model: "test", latency: 1, attempts: 1, attemptedProviders: ["openai"] });
});
describe("AI execution", () => {
  it("retries a temporary Gemini failure once with the same key", async () => {
    mocks.settings.mockResolvedValue({ configured: true, provider: "gemini" });
    mocks.keys.mockResolvedValue({ gemini: "test-gemini-key" });
    mocks.gemini.mockRejectedValueOnce({ status: 503 });
    const result = await runAI({ userId: "a", prompt: "Return JSON." });
    expect(result.provider).toBe("gemini");
    expect(mocks.gemini).toHaveBeenCalledTimes(2);
    expect(mocks.platform).not.toHaveBeenCalled();
    expect(mocks.commit).toHaveBeenCalledOnce();
  });
  it("retries a missing OpenAI model with the same user key", async () => {
    vi.stubEnv("OPENAI_MODEL", "unsupported-model");
    mocks.post.mockResolvedValueOnce({ status: 404, data: { error: { code: "model_not_found" } } });
    const result = await runAI({ userId: "a", prompt: "Return JSON." });
    expect(result.model).toBe("gpt-4o-mini");
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(mocks.post.mock.calls[1][2].headers.Authorization).toBe("Bearer user-a-key");
  });
  const modules: AIUsageModule[] = ["resume-builder", "resume-analysis", "interview", "interview-answer",
    "interview-evaluation", "interview-feedback", "career-intelligence", "career-insights",
    "cover-letter", "linkedin-optimizer", "recruiter-simulation"];
  it.each(modules)("reserves and dispatches %s", async module => {
    const result = await runAI({ userId: "a", module, prompt: "Return JSON." });
    expect(result.credentialSource).toBe("user_key");
    expect(result.json).toEqual({ ok: true });
    expect(mocks.reserve).toHaveBeenCalledOnce();
    expect(mocks.commit).toHaveBeenCalledOnce();
    expect(mocks.post).toHaveBeenCalledWith("https://api.openai.com/v1/chat/completions",
      expect.objectContaining({ model: expect.any(String), messages: expect.any(Array) }),
      expect.objectContaining({ headers: { Authorization: "Bearer user-a-key" } }));
    expect(mocks.platform).not.toHaveBeenCalled();
  });
  it("uses only the selected Gemini or OpenRouter key", async () => {
    mocks.settings.mockResolvedValue({ configured: true, provider: "gemini" });
    mocks.keys.mockResolvedValue({ gemini: "gemini-user-key" });
    expect((await runAI({ userId: "a", prompt: "JSON" })).provider).toBe("gemini");
    expect(mocks.geminiKeys).toEqual(["gemini-user-key"]);
    mocks.settings.mockResolvedValue({ configured: true, provider: "openrouter" });
    mocks.keys.mockResolvedValue({ openrouter: "router-user-key" });
    expect((await runAI({ userId: "a", prompt: "JSON" })).provider).toBe("openrouter");
    expect(mocks.post).toHaveBeenCalledWith("https://openrouter.ai/api/v1/chat/completions",
      expect.any(Object), expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer router-user-key" }) }));
  });
  it("rolls back transient failures without switching providers", async () => {
    mocks.post.mockResolvedValue({ status: 429 });
    await expect(runAI({ userId: "a", prompt: "JSON" })).rejects.toMatchObject({ status: 429 });
    expect(mocks.release).toHaveBeenCalledWith(reservation);
    expect(mocks.platform).not.toHaveBeenCalled();
    expect(mocks.commit).not.toHaveBeenCalled();
  });
  it("does not treat 403 as an invalid key", async () => {
    mocks.post.mockResolvedValue({ status: 403 });
    await expect(runAI({ userId: "a", prompt: "JSON" })).rejects.toMatchObject({ status: 403 });
    expect(mocks.platform).not.toHaveBeenCalled();
  });
  it("uses the free allowance only after confirmed authentication failure", async () => {
    mocks.post.mockResolvedValue({ status: 401 });
    const result = await runAI({ userId: "a", prompt: "JSON" });
    expect(result.credentialSource).toBe("platform_free_quota");
    expect(mocks.release).toHaveBeenCalledOnce();
    expect(mocks.free).toHaveBeenCalledWith("a");
  });
  it("fails closed when settings cannot be read or decrypted", async () => {
    mocks.keys.mockRejectedValue(new Error("decryption failed"));
    await expect(runAI({ userId: "a", prompt: "JSON" })).rejects.toThrow();
    expect(mocks.free).not.toHaveBeenCalled();
    expect(mocks.platform).not.toHaveBeenCalled();
  });
  it("releases platform quota on failure", async () => {
    mocks.settings.mockResolvedValue({ configured: false });
    mocks.platform.mockRejectedValue(new Error("timeout"));
    await expect(runAI({ userId: "a", prompt: "JSON" })).rejects.toThrow();
    expect(mocks.release).toHaveBeenCalledWith(reservation);
  });
});
