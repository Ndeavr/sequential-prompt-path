import { supabase } from "@/integrations/supabase/client";

/**
 * « Donnez au suivant » — confidential comments exchanged after a completed appointment.
 * Every rule is enforced by the database functions; this file only calls them.
 * Comment text is never logged, tracked or stored in the browser.
 */
export type PifAbout = "contractor" | "homeowner";
export type PifErrorCode =
  | "auth" | "not_participant" | "self" | "not_completed" | "consent_required"
  | "already_submitted" | "no_context" | "not_found"
  | "too_short" | "too_long" | "personal_data" | "abusive" | "accusation" | "threat"
  | "admin_only" | "unknown";

export interface PifStatus { side: PifAbout; completed: boolean; consented: boolean; commented: boolean }

const CODES: Array<[string, PifErrorCode]> = [
  ["PIF_AUTH_REQUIRED", "auth"], ["PIF_NOT_PARTICIPANT", "not_participant"], ["PIF_SELF", "self"],
  ["PIF_NOT_COMPLETED", "not_completed"], ["PIF_CONSENT_REQUIRED", "consent_required"],
  ["PIF_ALREADY_SUBMITTED", "already_submitted"], ["PIF_NO_CONTEXT", "no_context"], ["PIF_NOT_FOUND", "not_found"], ["PIF_ADMIN_ONLY", "admin_only"],
];
const MODERATION: PifErrorCode[] = ["too_short", "too_long", "personal_data", "abusive", "accusation", "threat"];

export class PifError extends Error {
  constructor(public code: PifErrorCode) { super(code); }
}

export function pifErrorCode(message: string | null | undefined): PifErrorCode {
  const text = message ?? "";
  const moderation = /PIF_MODERATION:([a-z_]+)/.exec(text)?.[1] as PifErrorCode | undefined;
  if (moderation && MODERATION.includes(moderation)) return moderation;
  return CODES.find(([key]) => text.includes(key))?.[1] ?? "unknown";
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (supabase as any).rpc(fn, args);
  if (error) throw new PifError(pifErrorCode(error.message));
  return data as T;
}

/** At most three texts, already ordered and capped by the server. */
export async function fetchPifComments(about: PifAbout, refId: string): Promise<string[]> {
  const rows = about === "contractor"
    ? await call<Array<{ comment: string }>>("pif_recent_about_contractor", { p_contractor_id: refId })
    : await call<Array<{ comment: string }>>("pif_recent_about_homeowner", { p_appointment_id: refId });
  return (rows ?? []).map((row) => row.comment).filter((text) => typeof text === "string").slice(0, 3);
}

export const fetchPifStatus = (appointmentId: string) =>
  call<PifStatus>("pif_status", { p_appointment_id: appointmentId });
export const givePifConsent = (appointmentId: string) =>
  call<unknown>("pif_consent", { p_appointment_id: appointmentId });
export const submitPifComment = (appointmentId: string, body: string) =>
  call<unknown>("pif_submit_comment", { p_appointment_id: appointmentId, p_body: body });
export const contestPifComment = (appointmentId: string, reason: string) =>
  call<unknown>("pif_contest", { p_appointment_id: appointmentId, p_reason: reason });

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function reportPifComment(about: PifAbout, refId: string, text: string, reason: string) {
  return call<unknown>("pif_report", {
    p_about: about, p_ref: refId, p_body_sha256: await sha256Hex(text), p_reason: reason,
  });
}

/** Admin review queue. Rows carry no author, reporter or participant identity. */
export interface PifAdminReport {
  report_id: string; kind: "report" | "contest"; reason: string | null;
  reported_at: string; comment_id: string; about: PifAbout; body: string;
}
export const fetchPifAdminReports = () => call<PifAdminReport[]>("pif_admin_open_reports", {});
export const resolvePifReport = (reportId: string, decision: "restore" | "remove") =>
  call<unknown>("pif_admin_resolve", { p_report_id: reportId, p_decision: decision });
