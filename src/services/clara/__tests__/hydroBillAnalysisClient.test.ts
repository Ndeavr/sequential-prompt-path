// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), invoke: vi.fn(), upload: vi.fn(), start: vi.fn(),
  context: vi.fn(), append: vi.fn(), pause: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: mocks.getSession }, functions: { invoke: mocks.invoke } },
}));
vi.mock("@/services/alexUploadService", () => ({ uploadAlexFile: mocks.upload }));
vi.mock("@/services/clara/claraContractorResume", () => ({ pauseActiveContractorFlow: mocks.pause }));
vi.mock("@/services/clara/claraSession", () => ({
  startOrResumeClaraSession: mocks.start, saveClaraContext: mocks.context, appendClaraMessage: mocks.append,
}));

import {
  analyzeHydroBillFile, HYDRO_BILL_MAX_BYTES, parseHydroBillResult,
  prepareHydroBillFile, saveHydroBillsToClara,
} from "../hydroBillAnalysisClient";

const session = (id = "owner-a") => ({ data: { session: { user: { id }, access_token: "synthetic-test-token" } }, error: null });
const pdf = () => new File(["%PDF-1.4\nsynthetic test"], "synthetic.pdf", { type: "application/pdf" });
const privateFile = () => ({
  id: "file-a", url: "blob:synthetic", name: "synthetic.pdf", mime: "application/pdf", bytes: 24,
  storagePath: "owner-a/clara/file-a.pdf", isGuest: false, kind: "document" as const,
});
const response = () => ({
  success: true,
  analysis: {
    provider: "Hydro-Québec", rate_label: "D", period_start: "2026-05-01", period_end: "2026-05-30",
    days: 30, consumption_kwh: 1800, current_consumption_before_tax: 165.48,
    current_consumption_after_tax: 190.26, amount_due: 300, equalized_payment: 200,
    unreadable_fields: [], observations: ["Le versement MVE est distinct du coût courant."],
  },
  calculation: {
    eligible: true, reason: null, first_tier_limit_kwh: 1200, first_tier_kwh: 1200, second_tier_kwh: 600,
    access: 13.85, subtotal: 165.48, gst: 8.27, qst: 16.51, total: 190.26, difference_before_tax: 0,
  },
  summary: "Période du 2026-05-01 au 2026-05-30 : 1800 kWh sur 30 jours. Le MVE est distinct du coût courant.",
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue(session());
  mocks.upload.mockResolvedValue({ ok: true, file: privateFile() });
  mocks.invoke.mockResolvedValue({ data: response(), error: null });
  mocks.start.mockResolvedValue({ session_id: "canonical-session", session_token: "canonical-token" });
  mocks.context.mockResolvedValue(undefined);
  mocks.append.mockResolvedValue(undefined);
  vi.stubGlobal("FileReader", class {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(file: File) {
      void file.arrayBuffer().then((bytes) => {
        this.result = `data:${file.type};base64,${Buffer.from(bytes).toString("base64")}`;
        this.onload?.();
      }).catch(() => this.onerror?.());
    }
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("Hydro invoice file and response boundaries", () => {
  it("keeps unreadable values null and preserves an actual zero", () => {
    const value = response();
    const raw = { ...value, analysis: { ...value.analysis, days: null, consumption_kwh: 0, amount_due: "300", equalized_payment: null }, calculation: { eligible: false } };
    const parsed = parseHydroBillResult(raw);
    expect(parsed.analysis.days).toBeNull();
    expect(parsed.analysis.consumption_kwh).toBe(0);
    expect(parsed.analysis.amount_due).toBeNull();
    expect(parsed.analysis.equalized_payment).toBeNull();
  });

  it("rejects incomplete successful calculations", () => {
    const value = response();
    expect(() => parseHydroBillResult({ ...value, calculation: { ...value.calculation, total: null } })).toThrow(/incomplet/);
    expect(() => parseHydroBillResult({ success: true, analysis: value.analysis })).toThrow(/lecture/);
  });

  it("uses the document signature, preserving the real PDF bytes", async () => {
    const source = new File(["%PDF-1.4\noriginal bytes"], "facture.bin", { type: "application/octet-stream", lastModified: 10 });
    const prepared = await prepareHydroBillFile(source);
    expect(prepared.type).toBe("application/pdf");
    expect(prepared.lastModified).toBe(10);
    expect(await prepared.text()).toBe(await source.text());
  });

  it("rejects renamed, empty and oversized files before any upload", async () => {
    await expect(analyzeHydroBillFile(new File(["not a PDF"], "facture.pdf", { type: "application/pdf" }), { userId: "owner-a" })).rejects.toThrow(/PDF/);
    await expect(prepareHydroBillFile(new File([], "empty.pdf"))).rejects.toThrow(/vide/);
    await expect(prepareHydroBillFile(new File([new Uint8Array(HYDRO_BILL_MAX_BYTES + 1)], "large.pdf"))).rejects.toThrow(/10 Mo/);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

describe("Authenticated real-document transport", () => {
  it("pins the intended owner inside the shared uploader before sending any bytes", async () => {
    const realUpload = await vi.importActual<typeof import("@/services/alexUploadService")>("@/services/alexUploadService");
    const request = vi.fn();
    vi.stubGlobal("XMLHttpRequest", request);
    mocks.getSession.mockResolvedValueOnce(session("owner-b"));
    const outcome = await realUpload.uploadAlexFile(pdf(), { expectedUserId: "owner-a", requireRecord: true });
    expect(outcome.ok).toBe(false);
    expect(outcome.error).toMatch(/compte a changé/);
    const controller = new AbortController();
    controller.abort();
    const cancelled = await realUpload.uploadAlexFile(pdf(), { expectedUserId: "owner-a", signal: controller.signal });
    expect(cancelled.ok).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it("requires the selected account before upload or AI invocation", async () => {
    mocks.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a" })).rejects.toThrow(/Connectez-vous/);
    mocks.getSession.mockResolvedValueOnce(session("owner-b"));
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a" })).rejects.toThrow(/Connectez-vous/);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("requires a private owner file even when retrying a previous upload", async () => {
    for (const uploadedFile of [{ ...privateFile(), isGuest: true }, { ...privateFile(), storagePath: "owner-b/clara/other.pdf" }]) {
      await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a", uploadedFile })).rejects.toThrow(/associé à votre compte/);
    }
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("stores a real record then sends PDF bytes with the current JWT to the existing endpoint", async () => {
    const file = pdf();
    const onUploaded = vi.fn();
    const analyzed = await analyzeHydroBillFile(file, { userId: "owner-a", onUploaded });
    expect(mocks.upload).toHaveBeenCalledWith(file, expect.objectContaining({ requireRecord: true, expectedUserId: "owner-a" }));
    expect(onUploaded).toHaveBeenCalledWith(privateFile());
    expect(mocks.invoke).toHaveBeenCalledWith("alex-analyze-image", expect.objectContaining({
      headers: { Authorization: "Bearer synthetic-test-token" },
      body: expect.objectContaining({ mode: "energy_bill", mime_type: "application/pdf", image_base64: Buffer.from(await file.arrayBuffer()).toString("base64") }),
    }));
    expect(analyzed.result.analysis.amount_due).toBe(300);
    expect(analyzed.result.calculation.subtotal).toBe(165.48);
  });

  it("fails closed if the account changes while the file is uploading", async () => {
    mocks.getSession.mockResolvedValueOnce(session()).mockResolvedValueOnce(session("owner-b"));
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a" })).rejects.toThrow(/Connectez-vous/);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("does not call the provider after a storage-record failure or cancellation", async () => {
    mocks.upload.mockResolvedValueOnce({ ok: false, error: "Enregistrement impossible" });
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a" })).rejects.toThrow(/Enregistrement/);
    const controller = new AbortController();
    controller.abort();
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a", uploadedFile: privateFile(), signal: controller.signal })).rejects.toThrow(/interrompue/);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("does not invent analysis when the provider is unavailable", async () => {
    mocks.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 429 } } });
    await expect(analyzeHydroBillFile(pdf(), { userId: "owner-a" })).rejects.toThrow(/limite/);
  });
});

describe("Canonical Clara continuity", () => {
  it("keeps per-file message ids stable when a second invoice succeeds on retry", async () => {
    const first = { id: "selection-a", result: parseHydroBillResult(response()) };
    const second = { id: "selection-b", result: parseHydroBillResult(response()) };
    await saveHydroBillsToClara([first], "batch-a", "owner-a");
    await saveHydroBillsToClara([first, second], "batch-a", "owner-a");
    expect(mocks.start).toHaveBeenCalledWith({ language: "fr", entrypoint: "blog_tarif_d" });
    expect(mocks.context).toHaveBeenCalledWith(expect.objectContaining({ detected_role: "homeowner", current_intent: "homeowner_problem" }));
    const messages = mocks.append.mock.calls.map(([message]) => message);
    expect(new Set(messages.filter((m) => m.role === "user").map((m) => m.clientMessageId))).toEqual(new Set(["hydro-batch-a-request"]));
    expect(new Set(messages.filter((m) => m.role === "assistant").map((m) => m.clientMessageId))).toEqual(new Set(["hydro-selection-a-results", "hydro-selection-b-results"]));
    expect(messages.every((m) => m.audience === "homeowner")).toBe(true);
    expect(JSON.stringify(messages)).not.toContain("synthetic.pdf");
  });

  it("never writes results to another account's conversation", async () => {
    mocks.getSession.mockResolvedValueOnce(session("owner-b"));
    await expect(saveHydroBillsToClara([{ id: "selection-a", result: parseHydroBillResult(response()) }], "batch-a", "owner-a")).rejects.toThrow(/Connectez-vous/);
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.context).not.toHaveBeenCalled();
    expect(mocks.append).not.toHaveBeenCalled();
  });
});
