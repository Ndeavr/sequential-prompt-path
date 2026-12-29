import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
  c.imageAlt ?? "", ...(c.intro ? [c.intro.title, c.intro.lead, ...c.intro.items, c.intro.close] : []), ...(c.terms ? [c.terms.text, c.terms.linkLabel] : []),
  ...(c.pillars ? [c.pillars.title, ...c.pillars.items.flatMap(i => [i.abbr, i.name, i.text])] : []),
  ...(c.showcase ? [c.showcase.label, c.showcase.aria, c.showcase.name, c.showcase.trade, ...c.showcase.modules, c.showcase.pending, c.showcase.signature, c.showcase.note, c.showcase.replay] : []),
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
    for (const id of ["noLeads", "appointmentModel", "whyProfile", "noSwitch"] as const) {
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
    for (const { id, c } of all) {
      const t = texts(c).join(" ");
      if (id !== "whyProfile") expect(t).not.toMatch(/ChatGPT/);
      expect(t).not.toMatch(/garanti|guarante|meilleur entrepreneur|best contractor|3 soumissions|three quotes|premier rendez-vous|rendez-vous gratuits?|free appointments?|\bAlex\b/i);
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

  it("why a profile: exact hook, real journeys, engines named only with a no-promise statement, no verified badge", () => {
    const fr = AUDIENCE_LANDING_COPY.whyProfile.fr, en = AUDIENCE_LANDING_COPY.whyProfile.en;
    expect(fr.h1).toEqual(["Demain, c’est déjà aujourd’hui."]);
    expect(en.h1).toEqual(["Tomorrow is already here."]);
    expect(fr.lead).toBe("Hier, il fallait être dans les Pages Jaunes. Aujourd’hui, il faut être sur Google. Maintenant, les clients demandent aussi conseil aux intelligences artificielles. Ton entreprise est-elle prête à être découverte?");
    expect(fr.stepsTitle).toBe("À quoi sert ton profil UNPRO?");
    expect([fr.primary.label, fr.secondary.label]).toEqual(["Créer mon profil", "Vérifier ma présence sur UNPRO"]);
    expect(audienceLandingHref("whyProfile", "profile", "fr")).toBe("/entrepreneurs/profil?lang=fr&utm_source=landing_why_profile&utm_medium=organic");
    expect(audienceLandingHref("whyProfile", "scan", "en")).toBe("/scan-ia?lang=en&utm_source=landing_why_profile&utm_medium=organic");
    expect(fr.showcase?.label).toBe("Illustration — exemple fictif");
    expect(fr.showcase?.signature).toBe("Une présence conçue pour être comprise.");
    expect(fr.pillars?.items.map(i => i.abbr)).toEqual(["SEO", "AEO", "GEO"]);
    for (const c of [fr, en]) for (const t of texts(c).filter(t => /ChatGPT|Gemini|Claude|Perplexity/.test(t) && !/\?$/.test(t)))
      expect(t, t).toMatch(/ne (le )?promet|n’y promet|promises? no|does not\b|Nobody can promise|illustr/);
    expect(texts(fr).join(" ")).not.toMatch(/partenaire|intégr|connecté à|certifié|badge vérifié/i);
    expect(texts(en).join(" ")).not.toMatch(/partner|integrat|certified|verified badge/i);
  });

  it("keep your tools: exact hook, real activation and personalized-offer journeys, terms beside every call to action", () => {
    const fr = AUDIENCE_LANDING_COPY.noSwitch.fr, en = AUDIENCE_LANDING_COPY.noSwitch.en;
    expect(fr.h1.join(" ")).toBe("Ne changez pas votre façon de travailler. Changez la façon dont les clients vous trouvent.");
    expect(en.h1.join(" ")).toBe("Don’t change the way you work. Change the way customers find you.");
    expect(fr.lead).toBe("Vous n’avez pas besoin d’un autre logiciel à apprendre. Gardez votre CRM, vos outils et votre routine. Clara vous aide à trouver des propriétaires, à qualifier leurs besoins et à planifier des rendez-vous exclusifs selon vos disponibilités.");
    expect(fr.stepsTitle).toBe("L’IA s’adapte à votre entreprise, pas l’inverse");
    expect([fr.primary.label, fr.secondary.label]).toEqual(["Activer mon profil — 350\u00a0$", "Discuter avec Clara"]);
    expect(audienceLandingHref("noSwitch", "activation", "fr")).toBe("/entrepreneurs/activation-350?lang=fr&utm_source=landing_no_switch&utm_medium=organic");
    expect(audienceLandingHref("noSwitch", "offer", "en")).toBe("/entrepreneur/devis-personnalise?lang=en&utm_source=landing_no_switch&utm_medium=organic");
    expect(fr.steps).toHaveLength(4);
    expect(fr.intro?.items).toHaveLength(5);
    for (const c of [fr, en]) {
      const t = texts(c).join(" ");
      expect(t).not.toMatch(/forfait|\bplans?\b|classement|ranking|Google|intégration|integrat|synchronis|sync\b/i);
      expect(c.terms?.path).toBe("/conditions");
    }
    expect(fr.terms?.text).toMatch(/paiement unique en dollars canadiens/);
    expect(fr.terms?.text).toMatch(/droits de rendez-vous d’une offre personnalisée sont précisés avant le paiement/);
    expect(en.terms?.text).toMatch(/appointment rights of a personalized offer are set out before payment/);
    render(<HelmetProvider><MemoryRouter><PageAudienceLanding landing="noSwitch" lang="fr" /></MemoryRouter></HelmetProvider>);
    for (const slot of ["hero", "offer", "close"]) {
      const p = screen.getByTestId("audience-terms-" + slot);
      expect(p.textContent).toContain(fr.terms!.text);
      expect(p.querySelector("a")?.getAttribute("href")).toBe("/conditions");
    }
    expect(screen.getByRole("img", { name: fr.imageAlt! })).toBeTruthy();
  });

  it("the profile illustration renders its finished state, is labelled fictitious and can be replayed", () => {
    render(<HelmetProvider><MemoryRouter><PageAudienceLanding landing="whyProfile" lang="fr" /></MemoryRouter></HelmetProvider>);
    const s = AUDIENCE_LANDING_COPY.whyProfile.fr.showcase!;
    expect(screen.getByRole("img", { name: s.aria })).toBeTruthy();
    for (const t of [s.label, s.signature, s.note, s.pending, ...s.modules, "ChatGPT", "Perplexity"]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByTestId("profile-draw").getAttribute("data-paused")).toBe("false");
    const before = screen.getByTestId("profile-draw-stage");
    fireEvent.click(screen.getByRole("button", { name: s.replay }));
    expect(screen.getByTestId("profile-draw-stage")).not.toBe(before);
    expect(screen.queryByTestId("profile-draw")).toBeTruthy();
  });

  it("binds French punctuation and amounts at the source, and adds no space before English punctuation", () => {
    for (const { lang, c } of all) for (const t of texts(c)) {
      if (lang === "fr") expect(t, t).not.toMatch(/ [:;!?»$%]|« /);
      else expect(t, t).not.toMatch(/\s[:;!?]/);
    }
  });
});
