/**
 * UNPRO — Suivi commercial: live reads/writes on the EXISTING CRM tables.
 *
 * Reads: admin-RLS tables only, after has_role(auth.uid(),'admin').
 * Writes (no send, no automation):
 *   - contractor_leads.assigned_admin_id / next_follow_up_at / metadata_json.suivi_commercial
 *   - leads.payload.suivi_commercial
 *   - crm_prospect_notes (the CRM's existing operator notes; prospect_id carries
 *     the verified prospect id when the record has one — so /admin/crm shows the
 *     same note — otherwise the source row id).
 * This module must never call an edge function or a sending RPC.
 */
import { supabase } from "@/integrations/supabase/client";
import { loadVerifiedEntry350 } from "@/services/kddV1Service";
import {
  assertSafeFollowupPatch, buildFollowupPatch, buildSalesDataset, classifyDelivery, isAutomationQueued,
  type AppointmentRow, type ContactEvidenceRow, type ContractorLeadRow, type ContractorRow, type DeliveryState,
  type FollowupEdit, type HomeownerLeadRow, type InternalActor, type ProfileRow, type ProjectRequestRow,
  type SalesRecord, type SourceTable,
} from "@/lib/salesFollowup/model";

const PAGE = 1000;
const MAX_PAGES = 20;
// Admin-only tables and JSON aliases are not all in the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Query = { eq: (c: string, v: unknown) => Query; not: (c: string, o: string, v: unknown) => Query };
type Loose = Record<string, string | null> & { meta?: { sid?: string | null } | null };

export class SalesAccessDeniedError extends Error {
  constructor() { super("admin_only"); }
}

async function readAll<T>(table: string, select: string, truncated: string[], filter?: (q: Query) => Query): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    let q = db.from(table).select(select);
    if (filter) q = filter(q);
    const { data, error } = await q
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data?.length) return out;
    offset += data.length;
  }
  throw new Error(`${table}: incomplete_read`);
}

async function requireAdmin(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth?.user?.id;
  if (!uid) throw new SalesAccessDeniedError();
  const { data: isAdmin, error } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
  if (error || isAdmin !== true) throw new SalesAccessDeniedError();
  return uid;
}

const LEAD_COLS = [
  "id", "source_type", "source_label", "company_name", "business_name", "full_name", "first_name", "last_name",
  "email", "email_normalized", "phone", "mobile_phone", "phone_e164", "phone_normalized", "phone_original",
  "website_normalized", "official_domain", "company_name_normalized", "city", "category_primary", "trade",
  "lead_status", "contact_status", "pipeline_status", "data_status", "priority_level", "payment_status",
  "profile_status", "paid_at", "profile_active_at", "assigned_admin_id", "assigned_affiliate_id",
  "next_follow_up_at", "last_contacted_at", "do_not_contact", "unsubscribed_at", "archived_at", "archived_reason",
  "contractor_id", "source_prospect_id", "created_by", "metadata_json", "created_at", "updated_at",
].join(",");

export interface Person { id: string; name: string }

export async function loadSalesFollowup() {
  const me = await requireAdmin();
  const truncated: string[] = [];
  const [contractorLeads, homeownerLeads, projectRequests, actors, appointments, contractors, roles, affiliates, outreach, sms, payments] =
    await Promise.all([
      readAll<ContractorLeadRow>("contractor_leads", LEAD_COLS, truncated),
      readAll<HomeownerLeadRow>("leads", "id,owner_profile_id,property_id,lead_type,city,intent,project_category,specialty_needed,urgency,status,matching_status,assigned_contractor_id,booked_at,payload,created_at", truncated),
      readAll<ProjectRequestRow>("project_requests", "id,user_id,intent,status,created_at,updated_at", truncated),
      readAll<InternalActor>("funnel_internal_actors", "id,user_id,email,phone,company_name,is_active,created_at", truncated),
      readAll<AppointmentRow>("appointments", "id,status,contractor_id,homeowner_user_id,lead_id,scheduled_at,created_at", truncated),
      readAll<ContractorRow>("contractors", "id,user_id,business_name,account_status,activation_status,is_published,published_at,created_at", truncated),
      readAll<{ user_id: string }>("user_roles", "id,user_id,role,created_at", truncated, (q) => q.eq("role", "admin")),
      readAll<{ id: string; name: string | null; first_name: string | null }>("affiliates", "id,name,first_name,created_at", truncated),
      readAll<Loose>("contractor_outreach_logs", "id,lead_id,channel,status,sent_at,created_at", truncated, (q) => q.not("lead_id", "is", null)),
      readAll<Loose>("sms_events_v2", "id,lead_id,status,sent_at,delivered_at,twilio_sid,created_at", truncated, (q) => q.not("lead_id", "is", null)),
      loadVerifiedEntry350(),
    ]);
  truncated.push(...payments.truncated);

  const adminUserIds: string[] = [...new Set(roles.map((r) => r.user_id))];
  const ownerIds = [...new Set([
    ...homeownerLeads.map((l) => l.owner_profile_id), ...projectRequests.map((r) => r.user_id), ...adminUserIds,
  ].filter(Boolean) as string[])];
  const profiles: ProfileRow[] = [];
  for (let i = 0; i < ownerIds.length; i += 100) {
    const chunk = ownerIds.slice(i, i + 100);
    for (const col of ["user_id", "id"]) {
      const { data, error } = await db.from("profiles").select("id,user_id,full_name,email,phone,city").in(col, chunk);
      if (error) throw new Error(`profiles: ${error.message}`);
      profiles.push(...(data ?? []));
    }
  }

  const contactEvidence: ContactEvidenceRow[] = [
    ...outreach.filter((o) => o.channel !== "sms").map((o) => ({ lead_id: o.lead_id, channel: String(o.channel), status: o.status, sent_at: o.sent_at })),
    ...sms.map((s) => ({ lead_id: s.lead_id, channel: "sms", status: s.status, sent_at: s.sent_at, delivered_at: s.delivered_at, provider_id: s.twilio_sid })),
  ];

  const dataset = buildSalesDataset({
    contractorLeads, homeownerLeads, projectRequests, actors, adminUserIds, profiles,
    contractors, appointments, contactEvidence, verifiedPayments: payments.byBusiness,
  });

  const profileByUser = new Map(profiles.filter((p) => p.user_id).map((p) => [p.user_id, p]));
  const admins: Person[] = adminUserIds.map((id) => {
    const p = profileByUser.get(id);
    return { id, name: p?.full_name || p?.email || id.slice(0, 8) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const affiliateNames: Record<string, string> = Object.fromEntries(
    affiliates.map((a) => [a.id, a.name || a.first_name || a.id.slice(0, 8)]));

  return { ...dataset, me, admins, affiliateNames, truncated, loadedAt: new Date().toISOString() };
}

export type SalesFollowupData = Awaited<ReturnType<typeof loadSalesFollowup>>;

/* --------------------------------- writes -------------------------------- */

const JSON_COLUMN: Partial<Record<SourceTable, string>> = { contractor_leads: "metadata_json", leads: "payload" };

/** Persists owner / next action / due date on the source row. Never sends. */
export async function saveFollowup(record: SalesRecord, edit: FollowupEdit) {
  const me = await requireAdmin();
  const { table, id } = record.source;
  const col = JSON_COLUMN[table];
  if (!col || !record.editable) throw new Error("read_only_source");
  const guarded = table === "contractor_leads";
  const { data: cur, error: readErr } = await db.from(table)
    .select(guarded ? `id,${col},pipeline_status` : `id,${col}`).eq("id", id).maybeSingle();
  if (readErr || !cur) throw new Error(readErr?.message ?? "source_row_not_found");
  // Rows queued for outreach are never touched: an edit must not be able to enrol a sequence.
  if (guarded && isAutomationQueued(cur.pipeline_status)) throw new Error("automation_queue_locked");
  const patch = buildFollowupPatch(table, cur[col], edit, me, new Date().toISOString());
  assertSafeFollowupPatch(table, patch);
  let update = db.from(table).update(patch).eq("id", id);
  if (guarded) {
    // Same statement refuses a row that entered the outreach queue since the read.
    update = cur.pipeline_status == null ? update.is("pipeline_status", null) : update.eq("pipeline_status", cur.pipeline_status);
  }
  // Fail closed rather than replacing concurrent CRM metadata.
  update = cur[col] == null ? update.is(col, null) : update.eq(col, JSON.stringify(cur[col]));
  const { data, error } = await update.select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length !== 1) throw new Error("update_not_applied");
}

export const noteTargetId = (r: SalesRecord) => r.verifiedProspectIds[0] ?? r.source.id;
const noteIds = (r: SalesRecord) => [...new Set([...r.sources.map((s) => s.id), ...r.verifiedProspectIds])];

export async function addNote(record: SalesRecord, text: string) {
  const me = await requireAdmin();
  const note = text.trim();
  if (!note) throw new Error("empty_note");
  const { data, error } = await db.from("crm_prospect_notes")
    .insert({ prospect_id: noteTargetId(record), note, author_id: me }).select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length !== 1) throw new Error("note_not_saved");
}

/* ------------------------------ record detail ---------------------------- */

export interface HistoryEntry {
  at: string | null; channel: "email" | "sms" | "call" | "other";
  state: DeliveryState; label: string; detail: string | null;
}
export interface NoteEntry { id: string; note: string; created_at: string; author_id: string | null }

const channelOf = (c: unknown): HistoryEntry["channel"] => {
  const s = String(c ?? "").toLowerCase();
  return s.includes("mail") || s === "courriel" ? "email" : s.includes("sms") ? "sms" : s.includes("call") || s.includes("appel") || s.includes("phone") ? "call" : "other";
};

export async function loadRecordDetail(record: SalesRecord): Promise<{ notes: NoteEntry[]; history: HistoryEntry[] }> {
  await requireAdmin();
  const leadIds = record.sources.filter((s) => s.table === "contractor_leads").map((s) => s.id);
  const must = <T,>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    return (r.data ?? []) as T;
  };
  const none = Promise.resolve({ data: [], error: null });
  const [notes, outreach, sms, drafts, calls, ...timelines] = await Promise.all([
    db.from("crm_prospect_notes").select("id,note,created_at,author_id").in("prospect_id", noteIds(record)).order("created_at", { ascending: false }).limit(100),
    leadIds.length ? db.from("contractor_outreach_logs").select("channel,template_key,status,sent_at,created_at,error_code").in("lead_id", leadIds).order("created_at", { ascending: false }).limit(100) : none,
    leadIds.length ? db.from("sms_events_v2").select("template_key,status,sent_at,delivered_at,twilio_sid,created_at,error_code").in("lead_id", leadIds).order("created_at", { ascending: false }).limit(100) : none,
    leadIds.length ? db.from("agent_outreach_messages").select("channel,variant,status,sent_at,scheduled_at,created_at,error").in("lead_id", leadIds).order("created_at", { ascending: false }).limit(50) : none,
    leadIds.length ? db.from("affiliate_lead_events").select("event_type,channel,created_at").in("lead_id", leadIds).order("created_at", { ascending: false }).limit(50) : none,
    ...record.verifiedProspectIds.slice(0, 3).map((id) => db.rpc("crm_prospect_timeline", { _prospect_id: id })),
  ]);

  const history: HistoryEntry[] = [];
  for (const o of must<Loose[]>(outreach, "contractor_outreach_logs")) {
    history.push({ at: o.sent_at ?? o.created_at, channel: channelOf(o.channel), label: o.template_key ?? o.channel ?? "", detail: o.error_code ?? o.status,
      state: classifyDelivery({ status: o.status, sentAt: o.sent_at }) });
  }
  for (const s of must<Loose[]>(sms, "sms_events_v2")) {
    history.push({ at: s.delivered_at ?? s.sent_at ?? s.created_at, channel: "sms", label: s.template_key ?? "SMS", detail: s.error_code ?? s.status,
      state: classifyDelivery({ status: s.status, sentAt: s.sent_at, deliveredAt: s.delivered_at, providerId: s.twilio_sid }) });
  }
  for (const d of must<Loose[]>(drafts, "agent_outreach_messages")) {
    history.push({ at: d.sent_at ?? d.scheduled_at ?? d.created_at, channel: channelOf(d.channel), label: d.variant ?? d.channel ?? "", detail: d.error ?? d.status,
      state: classifyDelivery({ status: d.status, sentAt: d.sent_at }) });
  }
  for (const c of must<Loose[]>(calls, "affiliate_lead_events")) {
    // A tap on "call" is not proof that a conversation took place.
    history.push({ at: c.created_at, channel: channelOf(c.channel ?? c.event_type), label: c.event_type ?? "", detail: null, state: c.event_type === "call_initiated" ? "to_verify" : "log" });
  }
  for (const t of timelines) {
    for (const e of must<Loose[]>(t, "crm_prospect_timeline")) {
      if (e.kind === "note") continue;
      const isSms = e.kind === "sms";
      history.push({ at: e.occurred_at, channel: isSms ? "sms" : e.kind === "action" ? channelOf(e.label) : "other", label: e.label ?? "", detail: e.detail,
        state: isSms ? classifyDelivery({ status: e.detail, sentAt: e.occurred_at, providerId: e.meta?.sid ?? null }) : "log" });
    }
  }
  history.sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  return { notes: must<NoteEntry[]>(notes, "crm_prospect_notes"), history };
}
