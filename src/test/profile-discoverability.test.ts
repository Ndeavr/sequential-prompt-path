// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const dir = "src/pages/entrepreneur/";
const page = readFileSync(dir + "PageProfileDiscoverability.tsx", "utf8");
const css = readFileSync(dir + "ProfileDiscoverability.css", "utf8");
const router = readFileSync("src/app/router.tsx", "utf8");
const sitemap = readFileSync("scripts/generate-sitemaps.ts", "utf8");
const landing = readFileSync(dir + "PageEntrepreneursLanding.tsx", "utf8");

describe("UNPRO profile discoverability landing", () => {
  it("mounts separate indexable French and English URLs", () => {
    for (const path of ["/entrepreneurs/pourquoi-un-profil", "/en/contractors/why-a-profile"]) {
      expect(router).toContain('path="' + path + '"');
      expect(sitemap).toContain('path: "' + path + '"');
      expect(landing).toContain(path);
    }
    expect(router.indexOf('path="/entrepreneurs/pourquoi-un-profil"')).toBeLessThan(router.indexOf('path="/entrepreneurs/:slug"'));
    expect(page).toContain('rel="canonical"');
    expect(page).toContain('hrefLang="fr-CA"');
    expect(page).toContain('hrefLang="en-CA"');
  });
  it("draws four edges, reveals fields, illustrates search engines, and offers a replay and skip", () => {
    for (const stage of ["pd-line-top", "pd-line-right", "pd-line-bottom", "pd-line-left", "pd-fields", "pd-pillar-nodes", "pd-engine-labels"]) {
      expect(page).toContain(stage);
      expect(css).toContain(stage);
    }
    expect(page).toContain("setRun(n => n + 1)");
    expect(page).toContain("setComplete(true)");
    expect(css).toContain("prefers-reduced-motion:reduce");
    expect(css).toContain("@media(max-width:420px)");
    expect(css).not.toContain("infinite");
  });
  it("does not claim external AI inclusion or transact from the demonstration", () => {
    expect(page).toContain("profil fictif");
    expect(page).toContain("ne garantit ni indexation");
    expect(page).toContain("fictional profile");
    expect(page).toContain("does not guarantee indexing");
    expect(page).not.toMatch(/(?:supabase\.(?:from|rpc|functions\.invoke)\s*\(|\bfetch\s*\()/);
    expect(page).toContain('campaignLink("/entrepreneurs/activation-350", search');
    expect(page).toContain("OFFER_350.price_label");
    expect(page).toContain("Aucun rendez-vous inclus par défaut");
  });
});
