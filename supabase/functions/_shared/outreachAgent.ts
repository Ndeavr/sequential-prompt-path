/**
 * UNPRO — Admin sales-agent outreach policy (pure, fail-closed).
 * Used by `outreach-quota-status` (admin-only) for the external Gmail agent via
 * the app MCP server. It never sends: it qualifies, claims a slot of the shared
 * 25 companies/day budget through `claim_outreach_email`, and settles it.
 */

export const SHARED_DAILY_CAP = 25; // mirrors claim_outreach_email / reserve_outreach_sms_slot
export const TORONTO_TZ = "America/Toronto";
export const POSTAL_ADDRESS = "281, rue Saint-Paul, Montréal (Québec) H2Y 1H1, Canada";

export interface AgentLead {
  id: string;
  company_name?: string | null;
  business_name?: string | null;
  city?: string | null;
  trade?: string | null;
  category_primary?: string | null;
  source_type?: string | null;
  source_label?: string | null;
  metadata_json?: Record<string, unknown> | null;
  email?: string | null;
  do_not_contact?: boolean | null;
  unsubscribed_at?: string | null;
  archived_at?: string | null;
  compliance_review_required?: boolean | null;
  last_sms_at?: string | null;
  last_email_at?: string | null;
  last_contacted_at?: string | null;
  personal_sms_sent_at?: string | null;
  opened_at?: string | null;
  clicked_at?: string | null;
  onboarding_started_at?: string | null;
  payment_started_at?: string | null;
  priority_score?: number | null;
}

/** 1 warm · 2 institutional partner · 3 Laval painter · 4 other. */
export function priorityTier(l: AgentLead): 1 | 2 | 3 | 4 {
  if (l.source_type === "checkout_abandon" || l.opened_at || l.clicked_at || l.onboarding_started_at || l.payment_started_at) return 1;
  const seg = String((l.metadata_json as any)?.segment ?? "").toLowerCase();
  if (seg === "institutional_partner" || l.source_type === "institutional_partner" || /institution/i.test(l.source_label ?? "")) return 2;
  const trade = `${l.trade ?? ""} ${l.category_primary ?? ""}`;
  if (/^\s*laval\s*$/i.test(l.city ?? "") && /peint|paint/i.test(trade)) return 3;
  return 4;
}

export function torontoDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TORONTO_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Gmail agent only: 08:00–21:00 America/Toronto, seven days a week. */
export function businessHoursOpen(d: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TORONTO_TZ, hour: "numeric", minute: "numeric", hour12: false }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "-1") % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "-1");
  const minutes = h * 60 + m;
  return minutes >= 8 * 60 && minutes < 21 * 60;
}

/**
 * Dedicated, fail-closed Gmail-agent configuration. The legacy global outreach
 * switch and its Stripe/SMS operational score intentionally do not open or
 * close this path; existing SMS senders and their historical pause stay intact.
 */
export function evaluateGmailAgentGate(enabled: unknown, configuredSender: unknown): OutreachGateDecision {
  if (enabled === undefined || enabled === null || String(enabled).trim() === "") {
    return { allowed: false, reason: "GMAIL_AGENT_OUTREACH_MISSING" };
  }
  if (String(enabled).trim().toLowerCase() !== "true") {
    return { allowed: false, reason: "GMAIL_AGENT_OUTREACH_DISABLED" };
  }
  if (!normalizeEmail(configuredSender)) {
    return { allowed: false, reason: "GMAIL_AGENT_SENDER_NOT_CONFIGURED" };
  }
  return { allowed: true, reason: "GMAIL_AGENT_OUTREACH_ENABLED" };
}

export type OutreachGateDecision = { allowed: boolean; reason: string };

/** Lead-level blockers for a first-contact email (before suppression/CASL). */
export function leadEmailBlock(l: AgentLead | null): string | null {
  if (!l) return "lead_not_found";
  if (l.archived_at) return "archived";
  if (l.do_not_contact) return "do_not_contact";
  if (l.unsubscribed_at) return "unsubscribed";
  if (l.compliance_review_required) return "compliance_review_required";
  if (!normalizeEmail(l.email)) return "no_email";
  if (l.last_sms_at || l.last_email_at || l.last_contacted_at || l.personal_sms_sent_at) return "already_contacted";
  return null;
}

export function normalizeEmail(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

export function claimKey(leadId: string, campaign: string): string {
  return `gmail-agent:${leadId}:${campaign}`;
}

/** Same counting rule as the SQL claim/reserve functions, by Toronto day. */
export function sharedUsage(
  claims: { created_at: string; updated_at: string; status: string }[],
  smsReservationsToday: number,
  now: Date,
) {
  const today = torontoDate(now);
  const email = claims.filter((c) =>
    c.status === "sending" || torontoDate(new Date(c.created_at)) === today || torontoDate(new Date(c.updated_at)) === today
  ).length;
  const used = email + smsReservationsToday;
  return { day_local: today, cap: SHARED_DAILY_CAP, used_email: email, used_sms: smsReservationsToday, used, remaining: Math.max(0, SHARED_DAILY_CAP - used) };
}

export interface ClaimDeps {
  now: Date;
  loadLead: (id: string) => Promise<AgentLead | null>;
  outreachAllowed: () => Promise<{ allowed: boolean; reason?: string }>;
  isSuppressed: (email: string) => Promise<boolean>;
  caslBasis: (email: string, campaign: string) => Promise<{ ok: boolean; basis?: string; reason?: string }>;
  claim: (key: string, email: string, campaign: string) => Promise<string>;
}

export type ClaimResult =
  | { ok: true; status: "claimed" | "claimed_retry"; key: string; email: string; basis: string }
  | { ok: false; reason: string };

/** Fail-closed ordering: gate → hours → lead → suppression → CASL → atomic claim. */
export async function decideEmailClaim(leadId: string, campaign: string, d: ClaimDeps): Promise<ClaimResult> {
  try {
    const gate = await d.outreachAllowed();
    if (!gate.allowed) return { ok: false, reason: `outreach_closed:${gate.reason ?? "disabled"}` };
    if (!businessHoursOpen(d.now)) return { ok: false, reason: "outside_business_hours" };
    const lead = await d.loadLead(leadId);
    const block = leadEmailBlock(lead);
    if (block) return { ok: false, reason: block };
    const email = normalizeEmail(lead!.email)!;
    if (await d.isSuppressed(email)) return { ok: false, reason: "suppressed" };
    const basis = await d.caslBasis(email, campaign);
    if (!basis.ok) return { ok: false, reason: `casl_${basis.reason ?? "no_basis"}` };
    const key = claimKey(leadId, campaign);
    const status = await d.claim(key, email, campaign);
    if (status !== "claimed" && status !== "claimed_retry") return { ok: false, reason: status };
    return { ok: true, status, key, email, basis: basis.basis ?? "unknown" };
  } catch {
    return { ok: false, reason: "check_failed" };
  }
}

/**
 * Only the single designated Gmail sales agent may reserve or settle a send.
 * `configured` comes from the server secret OUTREACH_SENDER_EMAIL; unset or
 * malformed means nobody may send (fail-closed). Other admins keep read,
 * import and qualification access.
 */
export function isDesignatedSender(callerEmail: unknown, configured: unknown): boolean {
  const want = normalizeEmail(configured);
  const got = normalizeEmail(callerEmail);
  return !!want && !!got && want === got;
}

/** Contact history summary without contact details. */
export function contactHistory(l: AgentLead | null, claimStatus: string | null) {
  return {
    emailed_at: l?.last_email_at ?? null,
    sms_at: l?.last_sms_at ?? l?.personal_sms_sent_at ?? null,
    last_contacted_at: l?.last_contacted_at ?? null,
    unsubscribed: !!l?.unsubscribed_at,
    do_not_contact: !!l?.do_not_contact,
    campaign_claim_status: claimStatus,
  };
}
