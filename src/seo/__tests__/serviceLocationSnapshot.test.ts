import { describe, expect, it } from "vitest";
import { renderServiceLocationSnapshot, serviceLocationRoutes } from "@/seo/serviceLocationSeo";
import { buildServiceLocationPage } from "@/seo/services/seoContentService";

const shell = '<html lang="fr"><head><title>UNPRO | De la soumission à la réalisation</title>' +
  '<meta name="robots" content="index,follow" /><meta data-static-head name="description" content="Accueil" />' +
  '<meta data-static-head property="og:url" content="https://unpro.ca/" /></head><body><div id="root"></div></body></html>';

describe("service × city first response", () => {
  it("gives /services/decontamination/longueuil its own title, canonical and text", () => {
    const html = renderServiceLocationSnapshot(shell, "decontamination", "longueuil");
    const data = buildServiceLocationPage("decontamination", "longueuil")!;
    expect(html).toContain("<title>Décontamination et amiante Longueuil | UNPRO</title>");
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('<link rel="canonical" href="https://unpro.ca/services/decontamination/longueuil" />');
    expect(html).toContain("<h1>Décontamination et amiante à Longueuil</h1>");
    expect(html).toContain('content="https://unpro.ca/services/decontamination/longueuil"');
    expect(html).not.toContain("De la soumission à la réalisation");
    expect(html).not.toContain('content="Accueil"');
    expect(html).not.toContain("hreflang");
    expect(html).not.toContain("noindex");
    expect(html).toContain('href="/conversation?q=');
    expect(html).toContain('href="/services/decontamination/brossard"');
    expect(html.match(/id="seo-service-jsonld"/g)).toHaveLength(1);
    expect(html).toContain('"BreadcrumbList"');
    for (const faq of data.faqs) expect(html).toContain(faq.question.slice(0, 20).replace(/'/g, "&#39;"));
  });

  it("states no number of offers, rating or review in structured data", () => {
    const html = renderServiceLocationSnapshot(shell, "decontamination", "longueuil");
    expect(html).not.toMatch(/offerCount|aggregateRating|"Review"|Rendez-vous garanti/i);
  });

  it("covers every existing service × city route once and refuses unknown ones", () => {
    const routes = serviceLocationRoutes();
    expect(new Set(routes.map(r => r.path)).size).toBe(routes.length);
    expect(routes.every(r => buildServiceLocationPage(r.service, r.city))).toBe(true);
    expect(() => renderServiceLocationSnapshot(shell, "service-inexistant", "longueuil")).toThrow();
    expect(() => renderServiceLocationSnapshot(shell, "decontamination", "ville-inexistante")).toThrow();
  });

  it("gives the two priority pages their search wording without the three-quotes advice", () => {
    const cases = [
      ["peinture-exterieure", "dorval", "Peinture extérieure à Dorval : prix et soumission | UNPRO", "<h1>Peinture extérieure à Dorval</h1>", "peintre"],
      ["isolation-entretoit", "montreal", "Isolation d’entretoit à Montréal : prix et conseils | UNPRO", "<h1>Isolation d&#39;entretoit à Montréal</h1>", "isolant"],
    ] as const;
    for (const [service, city, title, h1, word] of cases) {
      const html = renderServiceLocationSnapshot(shell, service, city);
      const data = buildServiceLocationPage(service, city)!;
      expect(html).toContain("<title>" + title + "</title>");
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(html).toContain('property="og:title" content="' + title + '"');
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html).toContain('rel="canonical" href="https://unpro.ca/services/' + service + "/" + city + '"');
      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain(h1);
      expect(data.metaDescription).toContain(word);
      expect(data.metaDescription).toContain("Clara");
      expect(data.metaDescription.length).toBeLessThanOrEqual(160);
      expect(data.faqs.length).toBeGreaterThanOrEqual(4);
      expect(html).not.toMatch(/3 soumissions|Combien de soumissions|garanti|subvention (garantie|assurée)|hreflang|noindex/i);
      expect(html).toContain('href="/conversation?q=');
      expect(html).toContain("lang=fr");
    }
  });

  it("leaves every other service page on the shared pattern", () => {
    const data = buildServiceLocationPage("peinture-exterieure", "laval")!;
    expect(data.metaTitle).toBe("Peinture extérieure Laval | UNPRO");
    expect(data.faqs.some(f => f.question.startsWith("Combien de soumissions"))).toBe(true);
  });
});
