import { beforeEach, describe, expect, it, vi } from "vitest";

const { upload, createSignedUrl, invoke } = vi.hoisted(() => ({
  upload: vi.fn(),
  createSignedUrl: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ upload, createSignedUrl }) },
    functions: { invoke },
  },
}));

import { analyzePhotoInline, uploadPaintingPhoto } from "@/features/paintingCalculator/services";

const file = { name: "wall.jpg", type: "image/jpeg" } as File;
const GUEST = "44444444-4444-4444-8444-444444444444";
const OWNER = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  upload.mockResolvedValue({ error: null });
  createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://example.test/signed" } });
  invoke.mockResolvedValue({ data: { analysis: { detectedCondition: "good" } }, error: null });
});

describe("painting photo upload authorization contract", () => {
  it("guest uploads to an unguessable folder and never receives a signed URL", async () => {
    const result = await uploadPaintingPhoto(file, `guest/${GUEST}`);
    expect(upload).toHaveBeenCalledWith(expect.stringMatching(`^guest/${GUEST}/`), file, { upsert: false, contentType: "image/jpeg" });
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(result?.publicUrl).toBe("");
  });

  it("signed-in owner receives only a one-hour signed URL", async () => {
    const result = await uploadPaintingPhoto(file, OWNER);
    expect(createSignedUrl).toHaveBeenCalledWith(expect.stringMatching(`^${OWNER}/`), 3600);
    expect(result?.publicUrl).toBe("https://example.test/signed");
  });

  it("analysis sends the authorized storage path instead of a browser signing URL", async () => {
    await analyzePhotoInline(`guest/${GUEST}/wall.jpg`);
    expect(invoke).toHaveBeenCalledWith("analyze-painting-photo", { body: { storage_path: `guest/${GUEST}/wall.jpg` } });
    expect(invoke.mock.calls[0][1].body).not.toHaveProperty("image_url");
  });
});
