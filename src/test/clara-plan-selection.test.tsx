import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isPlanChoiceMessage } from "@/services/clara/claraPlanSelection";

const hook = readFileSync("src/hooks/useAlexConversationLite.ts", "utf8");
const page = readFileSync("src/pages/PageHomeAlexConversationalLite.tsx", "utf8");

describe("Clara ne vend aucun forfait mensuel dans la conversation", () => {
  it.each(["Pro", "Premium", "Élite", "Signature", "Platine"])("« Je choisis le plan %s » est reconnu pour être refusé", (name) => {
    expect(isPlanChoiceMessage(`Je choisis le plan ${name}`)).toBe(true);
    expect(isPlanChoiceMessage(`  JE CHOISIS LE PLAN ${name}`)).toBe(true);
  });
  it("un message ordinaire n'est pas un choix de forfait", () => {
    expect(isPlanChoiceMessage("Je veux activer mon profil")).toBe(false);
  });
  it("le fil ne montre plus la comparaison de forfaits et ne transmet aucune donnée de forfait au paiement", () => {
    expect(hook).not.toContain('"plan_comparison"');
    expect(hook).not.toContain("fetchPlanDefinitions");
    expect(hook).not.toContain("recommended_plan:");
    const cards = [...hook.matchAll(/"stripe_payment_inline" as InlineCardType,\s*([^)]*)\)/g)].map((m) => m[1].trim().replace(/,$/, ""));
    expect(cards.length).toBeGreaterThanOrEqual(4);
    for (const data of cards) expect(data).toBe("{}");
    // Le choix d'un forfait nommé est traité avant tout autre fil et ne produit aucune carte.
    expect(hook.indexOf("isPlanChoiceMessage(text)")).toBeLessThan(hook.indexOf("CONTRACTOR SELF-SERVE: bypass"));
    expect(hook).toMatch(/isPlanChoiceMessage\(text\)\) \{[^}]*emitSafe\("alex", NO_MONTHLY_PLAN_IN_CHAT\);/);
  });
  it("une carte de paiement qui porte un forfait est refusée, jamais remplacée par l'activation 350 $", () => {
    expect(page).toContain('data-testid="plan-not-sold-in-chat"');
    expect(page).not.toContain("PanelAlexStripePaymentInline");
    expect(page.indexOf("plan-not-sold-in-chat")).toBeLessThan(page.indexOf("return <StandardActivationCard />"));
  });
});

import { enforcePolicy } from "@/services/alexResponsePolicyEngine";
import { createEmptyMemory } from "@/services/alexMemoryEngine";

describe("Filtre de réponses — mots entiers", () => {
  it("« paiement unique » n'est plus remplacé; « la paie » l'est toujours", () => {
    const mem = createEmptyMemory();
    const offer = "Activation de votre profil : 350 $ + taxes, paiement unique, 12 mois.";
    expect(enforcePolicy(offer, mem)).toBe(offer);
    expect(enforcePolicy("Nous gérons la paie de vos employés.", mem)).not.toContain("paie");
  });
});
