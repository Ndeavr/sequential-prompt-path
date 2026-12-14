import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Route, Routes, useSearchParams } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { buildActivation350Links, buildPreviewActivation350Url } from "@/lib/activation350Links";
import { readReturnPath } from "@/lib/authReturn";

const mock = vi.hoisted(() => ({ resolve: vi.fn(), session: vi.fn(), invoke: vi.fn(), telemetry: vi.fn(), redirect: vi.fn() }));
vi.mock("@/hooks/useNuclearCloseFemaleVoice", () => ({ resolveProspect: mock.resolve }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: mock.session }, functions: { invoke: mock.invoke },
  rpc: async () => ({ data: { status: "draft", available: null, pioneer_status: "draft", checkout_supported: false }, error: null }),
} }));
vi.mock("@/services/clara/claraContractorQualification", () => ({ getClaraQualification: () => ({ business_name: "" }) }));
vi.mock("@/lib/analytics/logFunnelEvent", () => ({ logFunnelEvent: mock.telemetry }));
vi.mock("@/lib/redirectToCheckout", () => ({ redirectToCheckout: mock.redirect }));

import LiveCompanyPreview from "@/pages/pro-landing/LiveCompanyPreview";
import Entry350FastCheckout from "@/components/entrepreneur/Entry350FastCheckout";

const previewQuery = new URLSearchParams({
  t: "synthetic-preview-token", token: "synthetic-alias-token", prospect: "synthetic-prospect",
  prospect_id: "synthetic-prospect-id", lead: "synthetic-lead", lead_id: "synthetic-lead-id",
  proposal: "a".repeat(64), affiliate_id: "synthetic-affiliate-id", ref: "test-ref",
  utm_source: "facebook", utm_medium: "paid_social", utm_campaign: "synthetic-preview",
  checkout: "success", session_id: "cs_test_synthetic_previous", offre: "synthetic-offer", activate: "0",
});

function expectOrganicUrl(href: string) {
  const url = new URL(href, "https://unpro.ca");
  expect(url.pathname).toBe("/entrepreneurs/activation-350");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    utm_source: "facebook", utm_medium: "paid_social", utm_campaign: "synthetic-preview",
    ref: "TEST-REF", from: "activation_350", activate: "1",
  });
}

describe("company preview token provenance", () => {
  it("starts organic activation with only the canonical referral and campaign attribution", () => {
    expectOrganicUrl(buildPreviewActivation350Url(previewQuery));
    expect(previewQuery.get("t")).toBe("synthetic-preview-token");
  });

  it("does not reinterpret malformed referral data or copy authorization aliases", () => {
    const query = new URLSearchParams("ref=%3Cscript%3E&aff=OTHER&affiliate=OTHER&activationToken=synthetic&returnTo=https://example.invalid");
    expect(buildPreviewActivation350Url(query)).toBe("/entrepreneurs/activation-350?from=activation_350&activate=1");
  });

  it("leaves the existing invited activation and validated proposal handoff unchanged", () => {
    const query = new URLSearchParams({ t: "synthetic-activation-token", proposal: "b".repeat(64), ref: "TEST-REF" });
    const url = new URL(buildActivation350Links(query).activate, "https://unpro.ca");
    expect(url.searchParams.get("t")).toBe("synthetic-activation-token");
    expect(url.searchParams.get("proposal")).toBe("b".repeat(64));
    expect(url.searchParams.get("ref")).toBe("TEST-REF");
  });
});

function Checkout() {
  const [query] = useSearchParams();
  return <Entry350FastCheckout query={query} />;
}
function view() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <HelmetProvider><BrowserRouter><Routes>
      <Route path="/atelier-synthetique" element={<LiveCompanyPreview slug="atelier-synthetique" />} />
      <Route path="/entrepreneurs/activation-350" element={<Checkout />} />
      <Route path="/login" element={<p>Connexion synthétique</p>} />
    </Routes></BrowserRouter></HelmetProvider>
  </QueryClientProvider>);
}

describe("preview to existing checkout — synthetic providers only", () => {
  beforeEach(() => {
    vi.clearAllMocks(); sessionStorage.clear(); localStorage.clear();
    window.history.replaceState({}, "", `/atelier-synthetique?${previewQuery}`);
    vi.spyOn(window, "matchMedia").mockImplementation(query => ({
      matches: true, media: query, onchange: null, addListener() {}, removeListener() {},
      addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
    }));
    mock.resolve.mockResolvedValue({ id: "synthetic-resolver-id", company_name: "Atelier Synthétique", city: "Ville Synthétique", category: "peinture", rating: null, reviews_count: null });
    mock.session.mockResolvedValue({ data: { session: { user: { id: "synthetic-user" } } }, error: null });
    mock.invoke.mockResolvedValue({ data: { url: "https://checkout.stripe.com/c/pay/cs_test_synthetic" }, error: null });
    mock.telemetry.mockResolvedValue(undefined);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState({}, "", "/"); });

  it("uses t only for preview resolution, then reaches checkout without transferring token or identity", async () => {
    view();
    const cta = await screen.findByRole("link", { name: "Activer mon profil — 350 $ + taxes" });
    expect(mock.resolve).toHaveBeenCalledWith({ slug: "atelier-synthetique", token: "synthetic-preview-token" });
    expectOrganicUrl(cta.getAttribute("href")!);
    expect(mock.invoke).not.toHaveBeenCalled();
    fireEvent.click(cta);
    expectOrganicUrl(window.location.href);
    expect(screen.getByTestId("entry-350-business-name")).toHaveValue("");
    fireEvent.change(screen.getByTestId("entry-350-business-name"), { target: { value: "Entreprise déclarée synthétique" } });
    fireEvent.click(screen.getByTestId("entry-350-checkout"));
    await waitFor(() => expect(mock.redirect).toHaveBeenCalledExactlyOnceWith("https://checkout.stripe.com/c/pay/cs_test_synthetic"));
    const [name, { body }] = mock.invoke.mock.calls[0];
    expect(name).toBe("create-checkout-session");
    expect(body).toMatchObject({ entryActivation: true, declaredCompanyName: "Entreprise déclarée synthétique", ref: "TEST-REF", source: "facebook", campaign: "synthetic-preview" });
    expect(body).not.toHaveProperty("activationToken");
    expect(body).not.toHaveProperty("affiliateProposalToken");
    expect(JSON.stringify(body)).not.toMatch(/synthetic-preview-token|synthetic-resolver-id|synthetic-prospect|synthetic-lead/);
    expect(new URL(body.successUrl).searchParams.has("t")).toBe(false);
    expect(new URL(body.cancelUrl).searchParams.has("t")).toBe(false);
  });

  it("saves the clean return path for sign-in and makes no Checkout request before authentication", async () => {
    mock.session.mockResolvedValue({ data: { session: null }, error: null });
    view();
    fireEvent.click(await screen.findByRole("link", { name: "Activer mon profil — 350 $ + taxes" }));
    fireEvent.change(screen.getByTestId("entry-350-business-name"), { target: { value: "Entreprise synthétique" } });
    fireEvent.click(screen.getByTestId("entry-350-checkout"));
    await screen.findByText("Connexion synthétique");
    expectOrganicUrl(readReturnPath()!);
    expect(mock.invoke).not.toHaveBeenCalled();
    expect(mock.redirect).not.toHaveBeenCalled();
  });

  it.each(["missing", "error"])("keeps organic signup available when the preview is %s", async state => {
    if (state === "missing") mock.resolve.mockResolvedValue(null);
    else mock.resolve.mockRejectedValue(new Error("synthetic resolver unavailable"));
    view();
    const cta = await screen.findByRole("link", { name: "Créer mon profil UNPRO — 350 $ + taxes" });
    expectOrganicUrl(cta.getAttribute("href")!);
    expect(screen.queryByText("Atelier Synthétique")).toBeNull();
    expect(mock.invoke).not.toHaveBeenCalled();
  });
});
