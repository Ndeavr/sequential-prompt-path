// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { observeFirstParty, PINNED_TRANSPORT } from "../../supabase/functions/_shared/caslFirstParty";

const evidence = {
  id: "11111111-1111-4111-8111-111111111111",
  destination_type: "email",
  destination_normalized: "info@synthetic-roof.ca",
  source_type: "company_website",
  source_url: "https://synthetic-roof.ca/",
  business_relevance_explanation: "Présentation UNPRO pertinente aux services de toiture déclarés par cette entreprise.",
};
const company = {
  business_name: "Synthetic Roof",
  category_primary: "toiture",
  website_url: "https://synthetic-roof.ca/",
};
const html = '<h1>Synthetic Roof</h1><p>Service de toiture info@synthetic-roof.ca</p><a href="/contact">Nous joindre</a><a href="/privacy">Confidentialité</a>';

function io(copy: string, policyOnly = false) {
  const transport = vi.fn(async (raw: RequestInfo | URL) => {
    const url = String(raw);
    const robots = url.endsWith("/robots.txt");
    const visible = !policyOnly || url.endsWith("/privacy") ? "<p>" + copy + "</p>" : "";
    return new Response(robots ? "User-agent: *\nDisallow:" : html + visible, {
      headers: { "content-type": robots ? "text/plain" : "text/html" },
    });
  });
  // This synthetic transport stands in for pinned HTTPS; production guards are unchanged.
  Object.assign(transport, { [PINNED_TRANSPORT]: true });
  return { fetch: transport as typeof fetch, resolve: async () => ["93.184.216.34"] };
}

describe("first-party refusal wording uses complete English tokens", () => {
  it.each([
    "Nous joindre EN Accueil Résidentiel Commercial",
    "Rénovation importante — Marketing",
    "Innovation et marketing",
    "Notre équipe intervient dans les propriétés commerciales.",
    "Nos services de peinture commerciale.",
  ])("does not invent a refusal from ordinary French copy: %s", async copy => {
    const result = await observeFirstParty(evidence, company, io(copy));
    expect(result.status).toBe("machine_verified");
    expect(result.pages).toHaveLength(3);
    expect(result.pages.every(page => !page.refusal)).toBe(true);
    expect(result.legal_consent_established).toBe(false);
    expect(result.policy.auto_eligibility_enabled).toBe(false);
  });

  it.each([
    "No solicitation.",
    "No unsolicited marketing emails.",
    "Do not send commercial offers.",
    "We are not interested in marketing offers.",
    "Unsolicited commercial email is prohibited.",
    "No commercial solicitations please.",
    "Aucune sollicitation commerciale.",
    "Pas de publicité.",
    "Nous n’acceptons pas de sollicitation commerciale.",
    "La sollicitation est interdite.",
    "Nous refusons les propositions commerciales.",
    "Veuillez ne pas nous transmettre de publicité.",
  ])("still rejects a real refusal on the policy page: %s", async copy => {
    const result = await observeFirstParty(evidence, company, io(copy, true));
    expect(result.status).toBe("rejected");
    expect(result.reason).toBe("solicitation_refused");
    const lastPage = result.pages[result.pages.length - 1];
    expect(lastPage?.url).toBe("https://synthetic-roof.ca/privacy");
    expect(lastPage?.refusal).toBe(true);
    expect(result.legal_consent_established).toBe(false);
  });
});
