import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  classifyScanQuery, cleanList, isPresentableBusinessName, matchesTokens, parseRbqNumber, searchTokens,
} from "../../supabase/functions/_shared/scanIaCompany";
import {
  activationHref, buildSimulation, COMPLETENESS_CRITERIA, computeCompleteness, manualProfile, profileFromResult,
} from "@/features/scanIA/companyPreview";
import { SCAN_COPY, SCAN_FAQ, scanJsonLd, scanSeoSnapshot } from "@/features/scanIA/scanLandingCopy";

const edge = readFileSync("supabase/functions/scan-ia-company-search/index.ts", "utf8");
const page = readFileSync("src/pages/scan-ia/PageScanIALanding.tsx", "utf8");

describe("/scan-ia — recherche par nom ou licence RBQ", () => {
  it("accepte la licence RBQ avec ou sans tirets et refuse les numéros incomplets", () => {
    expect(parseRbqNumber("5834-9101-01")).toEqual({ digits: "5834910101", formatted: "5834-9101-01" });
    expect(parseRbqNumber("5834910101")?.formatted).toBe("5834-9101-01");
    expect(parseRbqNumber(" 5834 9101 01 ")?.formatted).toBe("5834-9101-01");
    expect(parseRbqNumber("5834-9101")).toBeNull();
    expect(parseRbqNumber("Toiture 5834910101")).toBeNull();
    expect(classifyScanQuery("5834910101").kind).toBe("rbq");
  });

  it("cherche par nom sans accents ni forme juridique et exige 3 caractères", () => {
    expect(searchTokens("Construction Bau-Val inc.")).toEqual(["construction", "bau", "val"]);
    expect(matchesTokens("La Boîte à Outils", searchTokens("boite a outils"))).toBe(true);
    expect(matchesTokens("Isolation Solution Royal", searchTokens("toiture"))).toBe(false);
    expect(classifyScanQuery("ab")).toEqual({ kind: "invalid", reason: "too_short" });
    expect(classifyScanQuery("9167-1487")).toMatchObject({ kind: "name", numericOnly: true });
  });

  it("nettoie les listes et écarte comptes d'essai et courriels", () => {
    expect(cleanList('{"Rénovation générale",Cuisine}')).toEqual(["Rénovation générale", "Cuisine"]);
    expect(isPresentableBusinessName("e2e+run1@unpro.ca")).toBe(false);
    expect(isPresentableBusinessName("E2E Test Plombier Montréal")).toBe(false);
    expect(isPresentableBusinessName("Isolation Solution Royal")).toBe(true);
  });

  it("la fonction serveur reste en lecture seule et n'expose aucun contact ni CRM", () => {
    expect(edge).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/);
    expect(edge).not.toContain('from("contractors_prospects")');
    expect(edge).not.toContain("console.");
    const selects = [...edge.matchAll(/\.select\("([^"]+)"\)/g)].map((m) => m[1]).join(",");
    expect(selects).not.toMatch(/phone|email|address|website|postal|neq|user_id/);
    expect(edge).toContain('.eq("public_status", "verified_active")');
    expect(edge).toContain('.eq("eligibility_status", "eligible")');
  });
});

describe("/scan-ia — aperçu, score et activation", () => {
  const result = { key: "abc", name: "Atelier synthétique", city: "Laval", region: "Laval", rbq: "1234-5678-90", specialties: [], territory: [], source: "rbq_registry" as const, source_date: "2026-08-15", profile_path: null };

  it("recalcule un score transparent de 100 points", () => {
    expect(COMPLETENESS_CRITERIA.reduce((s, c) => s + c.points, 0)).toBe(100);
    expect(computeCompleteness(manualProfile("")).score).toBe(0);
    const p = profileFromResult(result);
    expect(computeCompleteness(p).score).toBe(35); // nom 15 + ville 10 + licence 10
    expect(computeCompleteness({ ...p, specialties: ["Toiture"], territory: ["Laval"], projects: "Réfections complètes" }).score).toBe(100);
  });

  it("garde la provenance : source publique ou déclaré, jamais un statut", () => {
    const p = profileFromResult(result);
    expect(p.provenance).toEqual({ name: "public", city: "public", rbq: "public" });
    expect(manualProfile("Mon entreprise").provenance).toEqual({ name: "declared" });
    expect(manualProfile("5834910101", "5834-9101-01")).toMatchObject({ name: "", rbq: "5834-9101-01" });
  });

  it("la simulation n'utilise que l'aperçu et liste ce qui manque", () => {
    const sim = buildSimulation(profileFromResult(result), "fr");
    expect(sim.answer).toContain("Atelier synthétique est une entreprise de Laval.");
    expect(sim.missing).toEqual(["specialties", "territory", "projects"]);
    expect(sim.answer).not.toMatch(/vérifié|recommand|garanti|meilleur/i);
    expect(SCAN_COPY.fr.simBadge).toBe("Simulation");
    expect(SCAN_COPY.en.simNote).toContain("not a real recommendation");
  });

  it("le lien d'activation ne transporte aucun renseignement de l'aperçu", () => {
    const href = activationHref(new URLSearchParams("ref=abc-1&utm_source=x&name=Atelier&rbq=1234567890"), "en");
    expect(href).toBe("/entrepreneurs/activation-350?utm_source=x&ref=ABC-1&from=activation_350&activate=1&lang=en");
    expect(page).toContain("rememberForActivation(profile)");
    expect(page).not.toMatch(/logFunnelEvent|\.from\(|trackCta/);
  });

  it("affiche l'offre exacte avant paiement, sans promesse externe", () => {
    for (const lang of ["fr", "en"] as const) {
      const lines = SCAN_COPY[lang].offerLines.join(" ");
      expect(lines).toMatch(/350/);
      expect(lines).toMatch(/12 (mois|months)/);
      expect(lines).toMatch(/\(0\)/);
      expect(JSON.stringify(SCAN_COPY[lang])).not.toMatch(/ChatGPT|Gemini|Alexa/);
      expect(SCAN_FAQ[lang].length).toBeGreaterThanOrEqual(6);
    }
  });

  it("publie des données structurées gratuites et un instantané sans résultat personnel", () => {
    const [app, faq] = scanJsonLd("fr") as any[];
    expect(app["@type"]).toBe("WebApplication");
    expect(app.offers).toMatchObject({ price: "0", priceCurrency: "CAD" });
    expect(faq["@type"]).toBe("FAQPage");
    const html = scanSeoSnapshot('<html><head><title>x</title><meta name="description" content="x" /></head><body><div id="root"></div></body></html>');
    expect(html).toContain('<link rel="canonical" href="https://unpro.ca/scan-ia" />');
    expect(html).toContain("Comment Clara présenterait-elle votre entreprise ?");
    expect(html).not.toMatch(/RBQ \d{4}-\d{4}-\d{2}/);
  });
});
