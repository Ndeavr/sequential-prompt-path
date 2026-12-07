import { beforeEach, describe, expect, it, vi } from "vitest";
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
import { captureLaunchNotification, launchContactSchema, publicRecoverySource, readFreeProfilePrefill, saveFreeProfilePrefill } from "@/lib/forms/launchNotification";
import { isPublicRecoveryError } from "@/components/errors/AppErrorBoundary";

beforeEach(() => { invoke.mockReset(); sessionStorage.clear(); });
describe("public recovery consent, privacy and real confirmation", () => {
  it("requires first name and valid email only", () => {
    expect(launchContactSchema.parse({ first_name: " Test ", email: " QA@EXAMPLE.INVALID " })).toEqual({ first_name: "Test", email: "qa@example.invalid" });
    expect(launchContactSchema.safeParse({ first_name: "", email: "qa@example.invalid" }).success).toBe(false);
    expect(launchContactSchema.safeParse({ first_name: "Test", email: "wrong" }).success).toBe(false);
  });
  it("never captures without explicit scoped consent", async () => {
    await expect(captureLaunchNotification({ first_name: "Test", email: "qa@example.invalid" }, "/reno-bulles", "fr", false)).rejects.toThrow("consent_required");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("retains safe known paths but removes queries, fragments, and dynamic identities", () => {
    expect(publicRecoverySource("/reno-bulles?t=private#email")).toBe("/reno-bulles");
    expect(publicRecoverySource("/pro/private-bearer")).toBe("/404");
    expect(publicRecoverySource("/en/private@example.invalid")).toBe("/en/404");
    expect(publicRecoverySource("/a/person-name")).toBe("/404");
  });
  it("requires a persisted server receipt; a generic ok is not success", async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });
    await expect(captureLaunchNotification({ first_name: "Test", email: "qa@example.invalid" }, "/reno-bulles", "fr", true)).rejects.toThrow("capture_unconfirmed");
  });
  it("does not turn a backend error into success", async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true, reference_code: "synthetic" }, error: new Error("refused") });
    await expect(captureLaunchNotification({ first_name: "Test", email: "qa@example.invalid" }, "/reno-bulles", "fr", true)).rejects.toThrow("capture_unconfirmed");
  });
  it("confirms only the saved receipt from the existing form endpoint", async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true, reference_code: "UNP-TEST-000001" }, error: null });
    expect(await captureLaunchNotification({ first_name: "Test", email: "qa@example.invalid" }, "/reno-bulles?secret=x", "en", true)).toEqual({ reference_code: "UNP-TEST-000001" });
    expect(invoke).toHaveBeenCalledWith("process-form-submission", { body: { action: "capture_launch_notification", first_name: "Test", email: "qa@example.invalid", source_page: "/reno-bulles", locale: "en", consent: true, hp: "" } });
  });
  it("prefills the existing signup privately and expires in 30 minutes", () => {
    saveFreeProfilePrefill({ first_name: "Test", email: "qa@example.invalid" });
    expect(readFreeProfilePrefill()).toEqual({ first_name: "Test", email: "qa@example.invalid" });
    const stored = JSON.parse(sessionStorage.getItem("unpro_free_profile_prefill") || "{}");
    stored.expires = Date.now() - 1;
    sessionStorage.setItem("unpro_free_profile_prefill", JSON.stringify(stored));
    expect(readFreeProfilePrefill()).toBeNull();
  });
  it.each(["/admin/commercial-eligibility", "/auth/callback", "/login", "/pro", "/dashboard/properties"])("does not mask protected errors on %s", path => {
    expect(isPublicRecoveryError(path, new Error("unavailable"))).toBe(false);
  });
  it.each(["authentication_required", "invalid_session", "401 Unauthorized", "403 Forbidden"])("does not mask public authentication error %s", message => {
    expect(isPublicRecoveryError("/reno-bulles", new Error(message))).toBe(false);
  });
  it("allows recovery of a public non-auth availability failure", () => {
    expect(isPublicRecoveryError("/reno-bulles", new Error("Failed to render"))).toBe(true);
  });
  it("keeps structured 401/403 errors out of the conversion view", () => {
    expect(isPublicRecoveryError("/reno-bulles", { status: 401, message: "Request failed" })).toBe(false);
    expect(isPublicRecoveryError("/reno-bulles", { context: { status: 403 } })).toBe(false);
  });
});