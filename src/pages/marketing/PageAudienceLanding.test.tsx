import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import PageAudienceLanding from "./PageAudienceLanding";
import { AUDIENCE_LANDING_COPY, AUDIENCE_LANDING_ORDER, AUDIENCE_LANDING_PATHS, audienceLandingHref, type AudienceLandingCopy } from "@/seo/audienceLandings";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr", setLang: vi.fn() }) }));

const texts = (c: AudienceLandingCopy) => [
  c.title, c.description, c.eyebrow, ...c.h1, c.tagline ?? "", c.lead, c.primary.label, c.secondary.label, c.stepsTitle,
  ...c.steps.flatMap(s => [s.title, s.text]),
  ...(c.compare ? [c.compare.title, c.compare.before.title, ...c.compare.before.items, c.compare.after.title, ...c.compare.after.items] : []),
  ...(c.offers ? [c.offers.title, ...c.offers.items.flatMap(o => [o.name, o.amount, o.note, o.text])] : []),
  ...c.blocks.flatMap(b => [b.title, ...b.paragraphs]), c.closeTitle, c.closeText, ...c.faq.flat(), ...c.related.map(r => r.label),
];
const all = AUDIENCE_LANDING_ORDER.flatMap(id => (["fr", "en"] as const).map(lang => ({ id, lang, c: AUDIENCE_LANDING_COPY[id][lang] })));

describe("audience landing pages", () => {
  it.each(all)("$id $lang: one H1, the brief's hook, existing journeys, language switch and FAQ", ({ id, lang, c }) => {
    render(<HelmetProvider><MemoryRouter><PageAudienceLanding landing={id} lang={lang} /></MemoryRouter></HelmetProvider>);
    const h1 = screen.getAllByRole("heading", { level: 1 });
    expect(h1).toHaveLength(1);
    for (const line of c.h1) expect(h1[0].textContent).toContain(line);
    expect(screen.getByTestId("audience-cta-primary").getAttribute("href")).toBe(audienceLandingHref(id, c.primary.to, lang));
    expect(screen.getByTestId("audience-cta-secondary").getAttribute("href")).toBe(audienceLandingHref(id, c.secondary.to, lang));
    expect(screen.getByRole("link", { name: c.alternate }).getAttribute("href")).toBe(AUDIENCE_LANDING_PATHS[id][lang === "fr" ? "en" : "fr"]);
    expect(document.querySelectorAll("details")).toHaveLength(c.faq.length);
    expect(c.faq.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps the requested hooks word for word", () => {
    expect(AUDIENCE_LANDING_COPY.noLeads.fr.h1.join(" ")).toBe("Tu paies encore ta pub? Pis ton agence te charge des frais? Pis en plus, faut que TU coures après les clients?");
    expect(AUDIENCE_LANDING_COPY.appointmentModel.fr.h1.join(" ")).toBe("Pas de frais de conception publicitaire. Pas de frais d’agence. Pas de frais par lead. Mais vous faites votre argent où?");
    expect(AUDIENCE_LANDING_COPY.anticipate.fr.h1.join(" ")).toBe("Ah, vous êtes là! On vous attendait justement!");
    expect(AUDIENCE_LANDING_COPY.anticipate.fr.tagline).toBe("UNPRO anticipe vos besoins.");
  });

  it("states the activation as 350 $ + taxes once, profile and 12 months of AI presence, with no appointments by default", () => {
    for (const id of ["noLeads", "appointmentModel"] as const) {
      const fr = texts(AUDIENCE_LANDING_COPY[id].fr).join(" "), en = texts(AUDIENCE_LANDING_COPY[id].en).join(" ");
      expect(fr).toContain("350\u00a0$\u00a0+\u00a0taxes");
      expect(fr).toContain("12\u00a0mois de présence IA sur UNPRO");
      expect(fr).toMatch(/ne comprend pas de rendez-vous par défaut/);
      expect(en).toContain("$350\u00a0+\u00a0tax");
      expect(en).toContain("12 months of AI presence on UNPRO");
      expect(en).toMatch(/includes no appointments by default/);
    }
    expect(texts(AUDIENCE_LANDING_COPY.anticipate.fr).join(" ")).not.toMatch(/350/);
  });

  it("makes no guarantee, ranking, volume or fixed appointment price claim, and never the three-quotes or shared-lead model", () => {
    for (const { c } of all) {
      const t = texts(c).join(" ");
      expect(t).not.toMatch(/garanti|guarante|meilleur entrepreneur|best contractor|3 soumissions|three quotes|ChatGPT|premier rendez-vous|rendez-vous gratuits?|free appointments?|\bAlex\b/i);
      expect(t).not.toMatch(/\d+\s*(rendez-vous|appointments)/i);
      expect(t).not.toMatch(/\d\s*\$\s*(par|\/)\s*rendez-vous|\$\d+\s*per appointment/i);
    }
  });

  it("presents anticipation as planning help built on voluntarily shared information, not a certain prediction", () => {
    const fr = texts(AUDIENCE_LANDING_COPY.anticipate.fr).join(" "), en = texts(AUDIENCE_LANDING_COPY.anticipate.en).join(" ");
    expect(fr).toMatch(/que vous choisissez de partager/);
    expect(fr).toMatch(/n’annoncent pas une défaillance avec certitude/);
    expect(fr).toMatch(/privés par défaut/);
    expect(en).toMatch(/you choose to share/);
    expect(en).toMatch(/do not announce a failure with certainty/);
  });

  it("binds French punctuation and amounts at the source, and adds no space before English punctuation", () => {
    for (const { lang, c } of all) for (const t of texts(c)) {
      if (lang === "fr") expect(t, t).not.toMatch(/ [:;!?»$%]|« /);
      else expect(t, t).not.toMatch(/\s[:;!?]/);
    }
  });
});
