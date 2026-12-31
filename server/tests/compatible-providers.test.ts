import { describe, it, expect, vi, beforeEach } from "vitest";
const post = vi.hoisted(() => vi.fn());
vi.mock("../src/lib/ai/utils/AIHttpClient.js", () => ({ aiHttp: { post } }));
import { CompatibleProvider } from "../src/lib/ai/providers/CompatibleProvider.js";
import { COMPATIBLE_PROVIDERS, type CompatibleProviderName } from "../src/lib/ai/providers/provider-catalog.js";

beforeEach(() => {
  post.mockReset();
  post.mockResolvedValue({ status: 200, data: { choices: [{ message: { content: '{"ok":true}' } }] } });
});
describe("compatible providers", () => {
  it.each(Object.keys(COMPATIBLE_PROVIDERS) as CompatibleProviderName[])("%s generates using its own endpoint", async name => {
    const result = await new CompatibleProvider(name, "test-key").generate("Return JSON");
    expect(result).toMatchObject({ provider: name, json: { ok: true } });
    expect(post).toHaveBeenCalledWith(COMPATIBLE_PROVIDERS[name].url + "/chat/completions",
      expect.objectContaining({ model: expect.any(String) }),
      expect.objectContaining({ headers: { Authorization: "Bearer test-key" } }));
  });
  it("reports rate limits", async () => {
    post.mockResolvedValue({ status: 429 });
    await expect(new CompatibleProvider("groq", "test-key").generate("JSON")).rejects.toMatchObject({ status: 429 });
  });
});
