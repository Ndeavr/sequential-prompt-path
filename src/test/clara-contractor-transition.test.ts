import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getClaraSessionToken } from "@/services/clara/claraSession";
import { pauseActiveContractorFlow, rememberActiveContractorFlow, resolveClaraContractorEntry } from "@/services/clara/claraContractorResume";

const box = readFileSync("src/components/home-light/ClaraConversationBox.tsx", "utf8");
const voice = readFileSync("src/components/voice/OverlayAlexVoiceFullScreen.tsx", "utf8");
const bridge = readFileSync("src/services/clara/claraVoiceBridge.ts", "utf8");

describe("Clara — transition entrepreneur", () => {
  const phrase = "Je vois, vous aimeriez obtenir plus de contrats. Commençons par analyser votre entreprise…";

  it("affiche et persiste la réponse avant la navigation texte", () => {
    expect(bridge).toContain(phrase);
    expect(box.indexOf("appendClaraMessage({")).toBeLessThan(box.indexOf("await finishContractorTransition(note)"));
    expect(box).toContain('suggestion.intent === "contractor_onboarding"');
    expect(box).toContain("contractorTransitionRef.current");
  });

  it("respecte le mouvement réduit et garde la pause Clara", () => {
    expect(box).toContain('(prefers-reduced-motion: reduce)');
    expect(box).toContain("setTransitionPause(true)");
    expect(box).toContain("window.setTimeout(resolve, TRANSITION_READ_MS)");
  });

  it("attend la fin ou l'annulation réelle de la voix avant la navigation", () => {
    expect(voice).toContain("Promise.race([speech, waitForClose])");
    expect(voice).toContain("localizeClaraScript(CLARA_CONTRACTOR_TRANSITION_TEXT, langRef.current)");
    expect(voice).toContain('recordClaraVoiceTurn("assistant", transitionText)');
    expect(voice).toContain("CLARA_CONTRACTOR_VOICE_FINISHED_EVENT");
    expect(box).toContain("CLARA_CONTRACTOR_VOICE_FINISHED_EVENT");
  });
});
describe("Clara — choix entrepreneur pilotés par l'audience", () => {
  it("remplace les choix propriétaire et navigue après 3 pulsations", () => {
    // Propriétaire par défaut, sauf entrée entrepreneur forcée ou reprise de la même conversation.
    const initializer = box.match(/useState<ClaraAudience>\(\(\) => ([^;]+)\);/)?.[1];
    expect(initializer).toBeDefined();
    const audience = new Function("activeCampaign", "forcedHomeowner", "forcedContractor", "hasActiveContractorFlow", `return ${initializer};`);
    expect(audience(false, false, false, () => false)).toBe("homeowner");
    expect(audience(false, false, true, () => false)).toBe("contractor");
    expect(audience(false, true, true, () => true)).toBe("homeowner");
    expect(audience(true, false, true, () => true)).toBe("homeowner");
    expect(box).toContain("Vérifier mon score IA");
    expect(box).toContain("Obtenir plus de contrats");
    expect(box).toContain("Compléter mon profil");
    expect(box).toContain("TRANSITION_PULSE_MS * TRANSITION_PULSES");
    expect(box.indexOf("TRANSITION_READ_MS));")).toBeLessThan(box.indexOf("setTransitionPause(true)"));
  });
});

describe("Clara — séparation des rôles (sémantique actuelle)", () => {
  it("propriétaire par défaut, entrepreneur seulement si forcé ou reprise explicite", () => {
    sessionStorage.clear(); localStorage.clear();
    expect(resolveClaraContractorEntry({})).toBe(false);
    expect(resolveClaraContractorEntry({}, "contractor")).toBe(true);
    getClaraSessionToken();
    rememberActiveContractorFlow(true);
    expect(resolveClaraContractorEntry({})).toBe(true);
    pauseActiveContractorFlow();
    expect(resolveClaraContractorEntry({ detected_role: "contractor" })).toBe(false);
    expect(resolveClaraContractorEntry({ current_intent: "homeowner" }, "contractor")).toBe(true);
  });
});
