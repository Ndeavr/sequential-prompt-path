import { afterEach, it, expect, vi } from "vitest";
import {
  cleanup,
  screen,
  render,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BenefitOffer } from "@/components/entrepreneur/BenefitOffer";
import { BenefitCase } from "@/components/entrepreneur/BenefitCase";
import { benefitAnswer, benefitIntent } from "@/lib/benefitIntent";
import type { Overview } from "@/lib/referralBenefits";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({}) }));
const overview: Overview = { eligible: true, appointments: [], claims: [] };
const reference = "LR-A1234567";
const props = { overview, reference, en: false, refresh: vi.fn() };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  rpc.mockReset();
});
it.each([true, false])(
  "offers member links in the selected language %s",
  (fr) => {
    render(
      <MemoryRouter>
        <BenefitOffer fr={fr} />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole("link");
    expect(links[0].getAttribute("href")).toContain("programme=guarantee");
    expect(links[1].getAttribute("href")).toContain(
      "programme=buyback&lang=" + (fr ? "fr" : "en"),
    );
    expect(document.body.textContent).toContain(
      fr ? "Aucun achat" : "No purchase",
    );
  },
);
it("does not offer benefits to an inactive contractor", () => {
  const { container } = render(
    <BenefitCase
      {...props}
      overview={{ ...overview, eligible: false }}
      program="buyback"
    />,
  );
  expect(container.childElementCount).toBe(0);
});
it.each([
  ["Site Web", "website"],
  ["Facebook", "facebook"],
  ["Bouche-à-oreille", "referral"],
  ["Autre plateforme", "platform"],
  ["Autre", "other"],
])(
  "submits %s without price, proof or qualification fields",
  async (label, platform) => {
    rpc.mockResolvedValue({ data: { status: "pending" } });
    render(<BenefitCase {...props} program="buyback" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByText(label));
    fireEvent.click(screen.getByText("Faire évaluer par Clara"));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("referral_benefit", {
        p_action: "request",
        p_reference: reference,
        p_data: { kind: "buyback", platform },
      }),
    );
    await screen.findByRole("status");
  },
);
it("displays the server valuation and never lets the reviewer change its amount", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  rpc.mockResolvedValue({ data: { status: "approved" } });
  render(
    <BenefitCase
      {...props}
      admin
      overview={{
        ...overview,
        claims: [
          {
            kind: "buyback",
            reference,
            status: "pending",
            platform: "website",
            valuation_basis: "local",
            credit_cents: 8450,
            reason: "",
          },
        ],
      }}
    />,
  );
  expect(screen.getByText(/84,50/)).toBeTruthy();
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Projet validé par le CRM" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Accorder le crédit"));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("referral_benefit", {
      p_action: "approve",
      p_reference: reference,
      p_data: { decision: "Projet validé par le CRM" },
    }),
  );
});
it("keeps a replacement separate from the lead valuation", () => {
  render(<BenefitCase {...props} program="guarantee" />);
  expect(screen.getByText("Aucun rendez-vous admissible")).toBeTruthy();
  expect(screen.queryByText("Facebook")).toBeNull();
});
it("routes Clara by intent and keeps ordinary renovation questions intact", () => {
  expect(benefitIntent("Mon lead vient de mon site Web")).toBe("buyback");
  expect(benefitIntent("Demande Facebook")).toBe("buyback");
  expect(benefitIntent("Garantie UNPRO")).toBe("guarantee");
  expect(benefitIntent("replacement appointment")).toBe("guarantee");
  expect(benefitIntent("garantie de toiture")).toBeNull();
  expect(benefitAnswer("buyback", false).text).toContain("Aucun achat");
});
