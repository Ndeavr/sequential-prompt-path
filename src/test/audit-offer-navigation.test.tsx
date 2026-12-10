import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditPersonalizedOfferCard } from "@/components/entrepreneur/AuditPersonalizedOfferCard";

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

vi.mock("@/lib/analytics/logFunnelEvent", () => ({
  logFunnelEvent: backend.logFunnelEvent,
}));

type OfferProps = ComponentProps<typeof AuditPersonalizedOfferCard>;

const props: OfferProps = {
  auditId: "synthetic-audit",
  auditToken: "synthetic-audit-token",
  score: 24,
  businessName: "Entreprise de test synthétique",
  city: "Ville synthétique",
  trade: "Peinture",
  returnPath: "/entrepreneurs/audit-ia?ref=URL-REF&utm_source=synthetic-newsletter&utm_medium=email&utm_term=synthetic-term&promo=TEST-PROMO&offer=synthetic-offer&proposal=synthetic-proposal",
  attribution: {
    ref: "SYNTHETIC-REF",
    prospectId: "synthetic-prospect",
    campaign: "synthetic-campaign",
    source: "synthetic-source",
    activationToken: "synthetic-activation-token",
  },
};

function Destination() {
  const location = useLocation();
  return <output data-testid="destination">{location.pathname}{location.search}</output>;
}

function renderOffer(overrides: Partial<OfferProps> = {}) {
  render(
    <MemoryRouter initialEntries={[props.returnPath]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/entrepreneurs/audit-ia" element={<AuditPersonalizedOfferCard {...props} {...overrides} />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function destination() {
  await waitFor(() => expect(screen.getByTestId("destination")).toBeInTheDocument());
  return new URL(screen.getByTestId("destination").textContent ?? "", "https://unpro.test");
}

function expectContext(url: URL) {
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    audit: props.auditId,
    audit_token: props.auditToken,
    entreprise: props.businessName,
    ville: props.city,
    metier: props.trade,
    ref: "SYNTHETIC-REF",
    t: "synthetic-activation-token",
    prospect: "synthetic-prospect",
    utm_campaign: "synthetic-campaign",
    utm_source: "synthetic-source",
    utm_medium: "email",
    utm_term: "synthetic-term",
    promo: "TEST-PROMO",
    offer: "synthetic-offer",
    proposal: "synthetic-proposal",
    from: "audit_ia",
    view: "personalized",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
  backend.invoke.mockRejectedValue(new Error("Unexpected backend call in navigation test"));
});

afterEach(cleanup);

describe("audit offer navigation preserves the contractor's context", () => {
  it("carries the chosen standard plan, audit, attribution and promotion to the existing intake", async () => {
    renderOffer();
    fireEvent.click(screen.getByText("Comparer les forfaits"));
    fireEvent.click(screen.getByRole("button", { name: "Élite", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Choisir Élite" }));

    const url = await destination();
    expect(url.pathname).toBe("/entrepreneur/devis-personnalise");
    expect(url.searchParams.get("plan")).toBe("elite_v2");
    expectContext(url);
    expect(backend.getSession).not.toHaveBeenCalled();
    expect(backend.invoke).not.toHaveBeenCalled();
    expect(backend.logFunnelEvent).not.toHaveBeenCalled();
  });

  it("opens the custom intake without forcing the selected plan or starting auth or checkout", async () => {
    renderOffer();
    fireEvent.click(screen.getByText("Comparer les forfaits"));
    fireEvent.click(screen.getByRole("button", { name: "Élite", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Construire mon forfait avec Clara" }));

    const url = await destination();
    expect(url.pathname).toBe("/entrepreneur/devis-personnalise");
    expect(url.searchParams.has("plan")).toBe(false);
    expectContext(url);
    expect(backend.getSession).not.toHaveBeenCalled();
    expect(backend.invoke).not.toHaveBeenCalled();
    expect(backend.logFunnelEvent).not.toHaveBeenCalled();
  });

  it("reopens the exact existing quote in personalized view for an authenticated contractor", async () => {
    backend.getSession.mockResolvedValue({
      data: { session: { user: { id: "synthetic-user" } } },
      error: null,
    });
    renderOffer({ quoteId: "synthetic-quote-001" });
    fireEvent.click(screen.getByRole("button", { name: "Construire mon forfait avec Clara" }));

    const url = await destination();
    expect(url.pathname).toBe("/entrepreneur/plan-personnalise/synthetic-quote-001");
    expect(url.searchParams.has("plan")).toBe(false);
    expectContext(url);
    expect(backend.getSession).toHaveBeenCalledTimes(1);
    expect(backend.invoke).not.toHaveBeenCalled();
    expect(backend.logFunnelEvent).not.toHaveBeenCalled();
  });
});
