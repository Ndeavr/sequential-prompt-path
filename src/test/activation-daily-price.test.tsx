import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ActivationDailyPrice from "@/components/entrepreneur/ActivationDailyPrice";
import { ACTIVATION_DAILY_CENTS, ACTIVATION_DAILY_COPY } from "@/lib/copy/activationDaily";
import { PRESENCE_OFFERS } from "../../supabase/functions/_shared/presenceOffers";

describe("activation daily presentation", () => {
  it("is the launch amount before tax spread over 365 days, rounded to the cent", () => {
    expect(PRESENCE_OFFERS.launch_12m.subtotal).toBe(35000);
    expect(ACTIVATION_DAILY_CENTS).toBe(96);
  });

  it("FR: benefit, 96 ¢ par jour, then the one-time payment, never daily billing", () => {
    render(<ActivationDailyPrice lang="fr" />);
    const texts = Array.from(screen.getByTestId("activation-daily-price").children).map(n => n.textContent);
    expect(texts.slice(0, 3)).toEqual(["Votre profil travaille pour vous", "96 ¢ par jour", "Paiement unique de 350 $ plus taxes pour 12 mois."]);
    expect(texts[3]).toMatch(/Équivalent arrondi.*365 jours.*Aucune facturation quotidienne/);
  });

  it("EN: benefit, 96¢ a day, then the one-time payment, never daily billing", () => {
    render(<ActivationDailyPrice lang="en" />);
    const texts = Array.from(screen.getByTestId("activation-daily-price").children).map(n => n.textContent);
    expect(texts.slice(0, 3)).toEqual(["Your profile works for you", "96¢ a day", "One-time payment of $350 plus tax for 12 months."]);
    expect(texts[3]).toMatch(/Rounded equivalent.*365 days.*Never billed daily/);
  });

  it("every sentence that names the daily figure also names the single payment", () => {
    for (const copy of Object.values(ACTIVATION_DAILY_COPY))
      for (const text of [copy.clara, copy.faqAnswer, copy.seo]) expect(text).toMatch(/350/), expect(text).toMatch(/paiement unique|one-time payment/i);
  });
});
