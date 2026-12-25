import { render, screen, cleanup } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { manualProfile, previewConfirmationNotice, profileFromResult, readPreviewDraft, savePreviewDraft, type ScanCompanyResult } from "@/features/scanIA/companyPreview";
import { SCAN_COPY } from "@/features/scanIA/scanLandingCopy";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr", setLang: vi.fn() }) }));
import PageScanIALanding from "@/pages/scan-ia/PageScanIALanding";

const result: ScanCompanyResult = { key: "synthetic", name: "Entreprise synthétique", city: "Laval", region: null, rbq: null,
  specialties: [], territory: [], source: "unpro_profile", source_date: null, profile_path: "/entrepreneur/synthetic" };
beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe("business confirmation notice", () => {
  it("requires explicit non-confirmation of an existing public profile for red", () => {
    expect(previewConfirmationNotice(profileFromResult({ ...result, confirmation_status: "unconfirmed" }))).toBe("unconfirmed");
    expect(previewConfirmationNotice(profileFromResult({ ...result, confirmation_status: "unconfirmed", profile_path: null }))).toBe("unknown");
    expect(previewConfirmationNotice(profileFromResult({ ...result, confirmation_status: "unconfirmed", source: "rbq_registry" }))).toBe("unknown");
  });
  it("uses neutral copy for absent or unknown evidence, never assumes unconfirmed", () => {
    expect(previewConfirmationNotice(profileFromResult(result))).toBe("unknown");
    expect(previewConfirmationNotice(profileFromResult({ ...result, confirmation_status: "unknown" }))).toBe("unknown");
  });
  it("omits the notice for confirmed businesses and manual entry", () => {
    expect(previewConfirmationNotice(profileFromResult({ ...result, confirmation_status: "confirmed" }))).toBeNull();
    expect(previewConfirmationNotice({ ...manualProfile("Entreprise synthétique"), confirmationStatus: "unconfirmed" })).toBeNull();
  });
  it("does not reuse browser drafts as confirmation evidence", () => {
    savePreviewDraft(profileFromResult({ ...result, confirmation_status: "unconfirmed" }));
    expect(readPreviewDraft()?.confirmationStatus).toBe("unknown");
  });
  it.each(["fr", "en"] as const)("renders an accessible neutral notice at the top in %s", (lang) => {
    savePreviewDraft(profileFromResult(result));
    render(<HelmetProvider><MemoryRouter initialEntries={[`/scan-ia?lang=${lang}`]}><PageScanIALanding /></MemoryRouter></HelmetProvider>);
    const notice = screen.getByTestId("scan-confirmation-notice");
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toHaveTextContent(SCAN_COPY[lang].confirmationNotice.unknown);
    expect(screen.getByTestId("scan-preview").firstElementChild).toBe(notice);
    expect(notice).not.toHaveClass("border-t-red-400");
  });
});