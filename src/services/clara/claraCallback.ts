/**
 * Clara callback request (homeowner): shown when no contractor is available or
 * when the conversation fails. Reuses the existing verified-account request
 * circuit (saved server-side with an internal notice). Nothing is sent before
 * the visitor submits; success is reported only after the server confirms.
 */
import { supabase } from "@/integrations/supabase/client";

export type ClaraCallbackKind = "none" | "tech";
type Lang = "fr" | "en";

const TEXT: Record<ClaraCallbackKind, Record<Lang, string>> = {
  none: {
    fr: "Je n’ai pas trouvé d’entrepreneurs disponibles en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !",
    en: "I couldn’t find any available contractors right now. I’ll take your contact details and someone will call you back shortly!",
  },
  tech: {
    fr: "Nous éprouvons une difficulté technique en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !",
    en: "We’re having a technical problem right now. I’ll take your contact details and someone will call you back shortly!",
  },
};

export const claraCallbackText = (kind: ClaraCallbackKind, lang: string): string => TEXT[kind][lang === "en" ? "en" : "fr"];
export const claraCallbackSavedText = (lang: string): string =>
  lang === "en" ? "Thank you. Your callback request has been saved." : "Merci. Votre demande de rappel est enregistrée.";

/** A closing statement that no contractor is available. A reply that still asks a question keeps qualifying. */
export function signalsNoContractor(text: string): boolean {
  if (!text || text.includes("?")) return false;
  const value = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, " ").toLowerCase();
  const pro = "(entrepreneur|professionnel|pro)s?\\b";
  return new RegExp(`\\b(pas|aucun\\w*)\\b.{0,40}\\b(trouve|disponible|admissible)\\w*.{0,50}\\b${pro}`).test(value)
    || new RegExp(`\\baucun\\w* ${pro}.{0,50}\\b(disponible|admissible|compatible|trouve)`).test(value)
    || /\bje (vais )?transmet\w* votre demande\b/.test(value)
    || /\b(no|couldn t find|could not find|unable to find|can t find)\b.{0,40}\b(contractor|professional)s?\b/.test(value);
}

export const validCallbackPhone = (value: string): boolean =>
  /^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(value.replace(/[\s().-]/g, ""));

/** The project as the visitor described it: their own recent messages, never a model summary. */
export function buildCallbackDescription(kind: ClaraCallbackKind, userMessages: string[], origin = "accueil"): string {
  const reason = kind === "tech" ? "difficulté technique" : "aucun entrepreneur disponible";
  const said = userMessages.map((m) => m.trim()).filter(Boolean).slice(-6);
  return [`Rappel Clara (${origin}) — ${reason}.`, ...said].join(" | ").slice(0, 1000);
}

const PENDING_KEY = "unpro_clara_callback";
/** Survives the sign-in round trip in the same tab (30 minutes). */
export function rememberClaraCallback(kind: ClaraCallbackKind | null): void {
  try {
    if (kind) sessionStorage.setItem(PENDING_KEY, JSON.stringify({ kind, until: Date.now() + 1800000 }));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch { /* optional storage */ }
}
export function readPendingClaraCallback(): ClaraCallbackKind | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
    return saved && saved.until > Date.now() && (saved.kind === "none" || saved.kind === "tech") ? saved.kind : null;
  } catch { return null; }
}

export type ClaraCallbackResult = "saved" | "auth" | "failed";
export async function submitClaraCallback(input: { name: string; phone: string; city: string; description: string }): Promise<ClaraCallbackResult> {
  try {
    const { data, error } = await supabase.functions.invoke("painting-appointment-request", {
      body: {
        name: input.name.trim(), phone: input.phone.trim(), city: input.city.trim(), description: input.description,
        other_project: true, contact_permission: true, postal_code: "", preferred_at: null, attribution: {},
      },
    });
    if (error) return (error as { context?: { status?: number } }).context?.status === 401 ? "auth" : "failed";
    return data?.request_id && data.status === "pending" ? "saved" : "failed";
  } catch { return "failed"; }
}
