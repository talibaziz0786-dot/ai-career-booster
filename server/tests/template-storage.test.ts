import { describe, it, expect, vi, afterEach } from "vitest";
const upload = vi.hoisted(() => vi.fn());
vi.mock("cloudinary", () => ({ v2: { uploader: { upload_stream: upload } } }));
import { uploadTemplate } from "../src/services/template-storage.service.js";

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe("template storage", () => {
  it("fails safely when storage is missing", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
    await expect(uploadTemplate({ originalname: "template.pdf" } as Express.Multer.File)).rejects.toThrow("not configured");
    expect(upload).not.toHaveBeenCalled();
  });
  it("uploads a supported file as a raw asset", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test");
    vi.stubEnv("CLOUDINARY_API_KEY", "test");
    vi.stubEnv("CLOUDINARY_API_SECRET", "test");
    upload.mockImplementation((_options, callback) => ({ end: () => callback(null, { secure_url: "https://example.invalid/template.pdf" }) }));
    const file = { originalname: "template.pdf", buffer: Buffer.from("test") } as Express.Multer.File;
    await expect(uploadTemplate(file)).resolves.toBe("https://example.invalid/template.pdf");
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ resource_type: "raw" }), expect.any(Function));
  });
});
