import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PageAiRecommendationAudit from "@/pages/entrepreneur/PageAiRecommendationAudit";
import { getClaraQualification } from "@/services/clara/claraContractorQualification";

const backend = vi.hoisted(() => ({
  getSession: vi.fn(),
  invoke: vi.fn(),
  logFunnelEvent: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: backend.getSession },
    functions: { invoke: backend.invoke },
  },
}));
vi.mock("@/lib/analytics/logFunnelEvent", () => ({ logFunnelEvent: backend.logFunnelEvent }));
vi.mock("@/utils/trackCopilotEvent", () => ({ trackCopilotEvent: vi.fn() }));
vi.mock("@/services/clara/claraQualificationPersistence", () => ({
  persistClaraQualification: vi.fn(),
  loadClaraQualification: vi.fn(),
}));
vi.mock("@/components/clara/ClaraFormAssistant", () => ({ default: () => null }));
vi.mock("@/components/audit-ia/AuditVideoBlock", () => ({ AuditVideoBlock: () => null }));

const audit = {
  audit_id: "synthetic-presence-audit",
  token: "synthetic-presence-audit-token",
  generated_at: "2026-12-10T12:00:00.000Z",
  business_name: "Entreprise synthétique du test",
  city: "Ville synthétique",
  trade: "Métier synthétique",
  readiness_score: 24,
  baseline: { facts: [], checks: [], recommendable: false, review_note: null },
  gaps: [],
  capacity: { status: "pending" },
};

const qualification = {
  business_name: audit.business_name,
  business_city: audit.city,
  primary_trade: audit.trade,
  customer_type: "Résidentiel",
  service_areas: ["Territoire synthétique A", "Territoire synthétique B"],
  preferred_work: ["Projet synthétique accepté"],
  excluded_work: ["Projet synthétique exclu"],
  excluded_areas: ["Territoire synthétique exclu"],
  preferred_project_sizes: ["Projet synthétique moyen"],
  goals: ["Préciser mes services"],
  preferences_captured: true,
  preferences_confirmed: true,
};

const attribution = {
  ref: "SYNTHETIC-REF",
  prospect: "synthetic-prospect",
  prospect_id: "synthetic-prospect-record",
  utm_source: "synthetic-newsletter",
  utm_medium: "email",
  utm_campaign: "synthetic-campaign",
  utm_content: "synthetic-content",
  utm_term: "synthetic-term",
  campaign: "synthetic-campaign-key",
  campaign_id: "synthetic-campaign-id",
  source: "synthetic-source",
  offer: "synthetic-offer",
  offre: "synthetic-offre",
  promo: "TEST-PROMO",
  code: "TEST-CODE",
  proposal: "synthetic-proposal",
  aff: "SYNTHETIC-AFF",
  affiliate: "synthetic-affiliate",
};

const initialPath = `/entrepreneurs/audit-ia?${new URLSearchParams({
  ...attribution,
  at: "synthetic-activation-token",
  entreprise: "Incoming declaration must not replace the audited company",
  checkout: "canceled",
  session_id: "synthetic-canceled-session",
})}`;

function Destination() {
  const location = useLocation();
  return <output data-testid="destination">{location.pathname}{location.search}</output>;
}

function renderAudit() {
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[initialPath]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/entrepreneurs/audit-ia" element={<PageAiRecommendationAudit />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
}

async function destination() {
  await waitFor(() => expect(screen.getByTestId("destination")).toBeInTheDocument());
  return new URL(screen.getByTestId("destination").textContent ?? "", "https://unpro.test");
}

function expectContext(url: URL) {
  expect(url.pathname).toBe("/entrepreneurs/profil");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    ...attribution,
    entreprise: audit.business_name,
    ville: audit.city,
    metier: audit.trade,
    audit: audit.audit_id,
    audit_token: audit.token,
    t: "synthetic-activation-token",
  });
  expect(url.searchParams.has("checkout")).toBe(false);
  expect(url.searchParams.has("session_id")).toBe(false);
  expect(getClaraQualification()).toEqual(qualification);
  expect(JSON.parse(sessionStorage.getItem("unpro_audit_ia_result") ?? "null")).toEqual(audit);
}

function expectOnlyAuditTelemetry() {
  expect(backend.getSession).not.toHaveBeenCalled();
  expect(backend.invoke).toHaveBeenCalled();
  for (const [name, request] of backend.invoke.mock.calls) {
    expect(name).toBe("ai-recommendation-audit");
    expect(request.body.action).toBe("event");
    expect(request.body).not.toHaveProperty("fallbackCredit");
    expect(request.body).not.toHaveProperty("entryActivation");
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem("unpro_audit_ia_result", JSON.stringify(audit));
  localStorage.setItem("unpro_clara_contractor_qualification", JSON.stringify(qualification));
  backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
  backend.invoke.mockRejectedValue(new Error("Synthetic unavailable telemetry"));
  backend.logFunnelEvent.mockResolvedValue(undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("audit presence continuation", () => {
  it("opens the profile-only journey with declarations and promotions intact when telemetry rejects", async () => {
    renderAudit();
    fireEvent.click(screen.getByRole("button", { name: "Bâtir ma présence — 350 $ + taxes" }));

    const url = await destination();
    expectContext(url);
    expect(url.searchParams.get("entry")).toBe("profile");
    expect(url.searchParams.get("from")).toBe("audit_ia_presence");
    expect(url.searchParams.has("plan")).toBe(false);
    expectOnlyAuditTelemetry();
  });

  it("keeps the standard profile action on its existing journey without selecting presence-only mode", async () => {
    backend.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    renderAudit();
    fireEvent.click(screen.getByRole("button", { name: "Améliorer ma présence IA" }));

    const url = await destination();
    expectContext(url);
    expect(url.searchParams.has("entry")).toBe(false);
    expect(url.searchParams.has("from")).toBe(false);
    expectOnlyAuditTelemetry();
  });

  it("does not wait for unavailable telemetry before opening the profile", async () => {
    backend.invoke.mockImplementation(() => new Promise(() => undefined));
    renderAudit();
    fireEvent.click(screen.getByRole("button", { name: "Bâtir ma présence — 350 $ + taxes" }));

    const url = await destination();
    expectContext(url);
    expect(url.searchParams.get("entry")).toBe("profile");
    expectOnlyAuditTelemetry();
  });
});
