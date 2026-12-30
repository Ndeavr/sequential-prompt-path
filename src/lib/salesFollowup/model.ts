/**
 * UNPRO — Suivi commercial (/admin/suivi-commercial) — pure model, no I/O.
 *
 * One work record per real prospect, built from the EXISTING CRM tables
 * (contractor_leads, leads, project_requests). Nothing is copied or stored
 * elsewhere: every record keeps its source table + id.
 *
 * Rules enforced here (covered by src/test/sales-followup.test.ts):
 *  - internal/test/founder/synthetic rows never reach work lists or KPIs; they
 *    are only counted, by reason, for audit;
 *  - duplicates collapse on linked ids, normalized email/phone, domain or
 *    company+city — two distinct projects of one homeowner never merge;
 *  - a conversion needs server evidence (linked profile, confirmed appointment,
 *    LIVE verified payment). A declared status without proof is "to_verify";
 *  - a prepared message is never an executed one.
 */

export type Audience = "entrepreneur" | "proprietaire";
export type SourceTable = "contractor_leads" | "leads" | "project_requests";
export type ExclusionReason =
  | "internal_actor" | "test_flag" | "qa_account" | "placeholder" | "internal_account";
export type ProofState = "verified" | "to_verify" | "none";
export type WorkStatus = "to_contact" | "contacted" | "in_progress" | "converted" | "do_not_contact" | "archived";
export type DeliveryState = "executed" | "prepared" | "failed" | "to_verify" | "log";

export interface Proof { state: ProofState; at: string | null; cents?: number | null; count?: number }
export interface SourceRef { table: SourceTable; id: string }

export interface SalesRecord {
  key: string;
  audience: Audience;
  source: SourceRef;
  /** Every source row represented by this record (primary first). */
  sources: SourceRef[];
  sourceLabel: string | null;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  service: string | null;
  qualification: string | null;
  status: WorkStatus;
  priority: string | null;
  ownerId: string | null;
  affiliateId: string | null;
  nextAction: string | null;
  dueAt: string | null;
  lastContactAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  archived: boolean;
  contractorIds: string[];
  prospectIds: string[];
  verifiedProspectIds: string[];
  /** Executed vs prepared-only contact attempts, from provider evidence. */
  contacts: { executed: number; prepared: number; failed: number; unverified: number };
  conversions: { profile: Proof; appointment: Proof; payment: Proof };
  /** Other distinct projects of the same homeowner (never merged). */
  siblingProjects: number;
  editable: boolean;
}

export interface InternalActor {
  user_id: string | null; email: string | null; phone: string | null;
  company_name: string | null; is_active: boolean | null;
}

export interface SalesMetadata {
  [key: string]: unknown;
  suivi_commercial?: { owner_id?: string | null; due_at?: string | null; next_action?: string | null };
  contractor_prospect_id?: string; verified_prospect_id?: string;
  duplicate_of?: string; project_request_id?: string;
  company_name?: string; contact_name?: string; primary_service?: string;
  email?: string; phone?: string; website?: string; source?: string;
}

export interface ContractorLeadRow {
  id: string; source_type: string | null; source_label: string | null;
  company_name: string | null; business_name: string | null; full_name: string | null;
  first_name: string | null; last_name: string | null;
  email: string | null; email_normalized: string | null;
  phone: string | null; mobile_phone: string | null; phone_e164: string | null;
  phone_normalized: string | null; phone_original: string | null;
  website_normalized: string | null; official_domain: string | null;
  company_name_normalized: string | null;
  city: string | null; category_primary: string | null; trade: string | null;
  lead_status: string | null; contact_status: string | null; pipeline_status: string | null;
  data_status: string | null; priority_level: string | null;
  payment_status: string | null; profile_status: string | null;
  paid_at: string | null; profile_active_at: string | null;
  assigned_admin_id: string | null; assigned_affiliate_id: string | null;
  next_follow_up_at: string | null; last_contacted_at: string | null;
  do_not_contact: boolean | null; unsubscribed_at: string | null;
  archived_at: string | null; archived_reason: string | null;
  contractor_id: string | null; source_prospect_id: string | null; created_by: string | null;
  metadata_json: SalesMetadata | null;
  created_at: string; updated_at: string | null;
}

export interface HomeownerLeadRow {
  id: string; owner_profile_id: string | null; property_id: string | null;
  lead_type: string | null; city: string | null; intent: string | null;
  project_category: string | null; specialty_needed: string | null; urgency: string | null;
  status: string | null; matching_status: string | null;
  assigned_contractor_id: string | null; booked_at: string | null;
  payload: SalesMetadata | null; created_at: string;
}

export interface ProjectRequestRow {
  id: string; user_id: string | null; intent: string | null; status: string | null;
  created_at: string; updated_at: string | null;
}

export interface ProfileRow {
  id: string; user_id: string | null; full_name: string | null;
  email: string | null; phone: string | null; city: string | null;
}

export interface ContractorRow {
  id: string; user_id: string | null; business_name: string | null;
  account_status: string | null; activation_status: string | null;
  is_published: boolean | null; published_at: string | null; created_at: string;
}

export interface AppointmentRow {
  id: string; status: string | null; contractor_id: string | null;
  homeowner_user_id: string | null; lead_id: string | null;
  scheduled_at: string | null; created_at: string;
}

export interface ContactEvidenceRow {
  lead_id: string | null; channel: string; status: string | null;
  sent_at: string | null; delivered_at?: string | null; provider_id?: string | null;
}

export interface SalesInput {
  contractorLeads: ContractorLeadRow[];
  homeownerLeads: HomeownerLeadRow[];
  projectRequests: ProjectRequestRow[];
  actors: InternalActor[];
  adminUserIds: string[];
  profiles: ProfileRow[];
  contractors: ContractorRow[];
  appointments: AppointmentRow[];
  contactEvidence: ContactEvidenceRow[];
  /** contractor_id → first LIVE verified payment (see lib/kdd computeEntry350). */
  verifiedPayments: Record<string, { date: string; cents: number }>;
}

/* ------------------------------ normalizers ------------------------------ */

/** North-American key: 10 digits, with or without +1 / punctuation. */
export function phoneKey(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) return d.slice(1);
  if (d.length === 10) return d;
  return d.length > 11 ? d : null;
}

export function emailKey(v: unknown): string | null {
  const e = String(v ?? "").trim().toLowerCase();
  return e.includes("@") ? e : null;
}

export function textKey(v: unknown): string | null {
  const t = String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
  return t || null;
}

const GENERIC_DOMAINS = new Set([
  "facebook.com", "m.facebook.com", "instagram.com", "linkedin.com", "google.com", "g.page",
  "business.site", "wixsite.com", "wix.com", "squarespace.com", "godaddysites.com", "sites.google.com",
  "pagesjaunes.ca", "yellowpages.ca", "gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "videotron.ca",
]);

export function domainKey(v: unknown): string | null {
  let s = String(v ?? "").trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  if (!s.includes(".") || GENERIC_DOMAINS.has(s)) return null;
  for (const g of GENERIC_DOMAINS) if (s.endsWith(`.${g}`)) return null;
  return s;
}

const truthy = (v: unknown) => v === true || String(v ?? "").toLowerCase() === "true";

/* ------------------------------- exclusions ------------------------------ */

export interface InternalRegistry {
  emails: Set<string>; phones: Set<string>; users: Set<string>; companies: Set<string>;
}

/** Canonical registry: active funnel_internal_actors + admin accounts. */
export function buildRegistry(actors: InternalActor[], adminUserIds: string[] = []): InternalRegistry {
  const r: InternalRegistry = { emails: new Set(), phones: new Set(), users: new Set(adminUserIds), companies: new Set() };
  for (const a of actors) {
    if (a.is_active === false) continue;
    const e = emailKey(a.email); if (e) r.emails.add(e);
    const p = phoneKey(a.phone); if (p) r.phones.add(p);
    if (a.user_id) r.users.add(a.user_id);
    const c = textKey(a.company_name); if (c) r.companies.add(c);
  }
  return r;
}

const TEST_META_KEYS = ["is_test", "internal_test", "e2e_test", "synthetic", "demo", "test"];
const QA_EMAIL = /^e2e\+.*@unpro\.ca$/;

export function contactExclusion(
  reg: InternalRegistry,
  c: { emails?: unknown[]; phones?: unknown[]; userIds?: (string | null | undefined)[]; company?: unknown },
): ExclusionReason | null {
  for (const e of c.emails ?? []) {
    const k = emailKey(e);
    if (!k) continue;
    if (reg.emails.has(k)) return "internal_actor";
    if (QA_EMAIL.test(k)) return "qa_account";
  }
  for (const p of c.phones ?? []) { const k = phoneKey(p); if (k && reg.phones.has(k)) return "internal_actor"; }
  const co = textKey(c.company); if (co && reg.companies.has(co)) return "internal_actor";
  for (const u of c.userIds ?? []) if (u && reg.users.has(u)) return "internal_account";
  return null;
}

export function contractorLeadExclusion(l: ContractorLeadRow, reg: InternalRegistry, testContractorIds: Set<string> = new Set()): ExclusionReason | null {
  const contact = contactExclusion(reg, {
    emails: [l.email, l.email_normalized],
    phones: [l.phone, l.mobile_phone, l.phone_e164, l.phone_normalized, l.phone_original],
    company: l.company_name ?? l.business_name,
  });
  if (contact) return contact;
  const m = l.metadata_json ?? {};
  if (TEST_META_KEYS.some((k) => truthy(m[k]))) return "test_flag";
  if ([l.lead_status, l.contact_status, l.pipeline_status].includes("internal_test")) return "test_flag";
  if (String(l.archived_reason ?? "").startsWith("internal_test")) return "test_flag";
  if (l.contractor_id && testContractorIds.has(l.contractor_id)) return "test_flag";
  if (l.data_status === "archived_placeholder") return "placeholder";
  return null;
}

export const isTestContractor = (c: ContractorRow) =>
  c.account_status === "test" || c.activation_status === "synthetic";

/* ------------------------------ union-find ------------------------------- */

function groupByKeys<T>(items: T[], keysOf: (t: T) => string[]): T[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const seen = new Map<string, number>();
  items.forEach((it, i) => {
    for (const k of keysOf(it)) {
      const j = seen.get(k);
      if (j === undefined) seen.set(k, i); else parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, T[]>();
  items.forEach((it, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), it]); });
  return [...groups.values()];
}

/* ------------------------------- evidence -------------------------------- */

const FAILED = new Set(["failed", "undelivered", "error", "bounced", "rejected", "blocked", "invalid_phone", "retry_scheduled", "contact_required", "canceled", "cancelled"]);
const DONE = new Set(["sent", "delivered", "opened", "clicked", "replied", "received", "completed", "success"]);

/** A send counts only with a done status AND provider evidence (id or timestamp). */
export function classifyDelivery(e: { status?: string | null; sentAt?: string | null; deliveredAt?: string | null; providerId?: string | null; dryRun?: boolean }): DeliveryState {
  const s = String(e.status ?? "").toLowerCase();
  if (e.dryRun) return "prepared";
  if (FAILED.has(s)) return "failed";
  const evidence = !!(e.sentAt || e.deliveredAt || e.providerId);
  if (DONE.has(s)) return evidence ? "executed" : "to_verify";
  // queued/accepted with a provider id: handed over, no receipt yet.
  if (evidence && e.providerId) return "to_verify";
  return "prepared";
}

export const MAX_NAMES_PER_CONTACT = 3;
const CONFIRMED_APPT = new Set(["confirmed", "completed"]);
const NONE: Proof = { state: "none", at: null };

/* --------------------------------- build --------------------------------- */

export interface SalesAudit {
  raw: Record<SourceTable, number>;
  excluded: Record<ExclusionReason, number>;
  excludedTotal: number;
  duplicatesMerged: number;
  duplicateGroups: number;
  archivedKept: number;
  /** Emails/phones/domains shared by several companies, ignored for merging. */
  sharedContactsIgnored: number;
}

export interface SalesDataset { records: SalesRecord[]; audit: SalesAudit }

const first = <T,>(...v: (T | null | undefined)[]) => v.find((x) => x !== null && x !== undefined && x !== "") ?? null;

export function buildSalesDataset(input: SalesInput): SalesDataset {
  const reg = buildRegistry(input.actors, input.adminUserIds);
  const audit: SalesAudit = {
    raw: { contractor_leads: input.contractorLeads.length, leads: input.homeownerLeads.length, project_requests: input.projectRequests.length },
    excluded: { internal_actor: 0, test_flag: 0, qa_account: 0, placeholder: 0, internal_account: 0 },
    excludedTotal: 0, duplicatesMerged: 0, duplicateGroups: 0, archivedKept: 0, sharedContactsIgnored: 0,
  };
  const exclude = (r: ExclusionReason) => { audit.excluded[r]++; audit.excludedTotal++; };

  const contractorById = new Map(input.contractors.map((c) => [c.id, c]));
  const testContractorIds = new Set(input.contractors.filter(isTestContractor).map((c) => c.id));
  const profileByAny = new Map<string, ProfileRow>();
  for (const p of input.profiles) { profileByAny.set(p.id, p); if (p.user_id) profileByAny.set(p.user_id, p); }

  const evidenceByLead = new Map<string, { executed: number; prepared: number; failed: number; unverified: number }>();
  for (const e of input.contactEvidence) {
    if (!e.lead_id) continue;
    const cur = evidenceByLead.get(e.lead_id) ?? { executed: 0, prepared: 0, failed: 0, unverified: 0 };
    const st = classifyDelivery({ status: e.status, sentAt: e.sent_at, deliveredAt: e.delivered_at, providerId: e.provider_id });
    if (st === "executed") cur.executed++; else if (st === "failed") cur.failed++; else if (st === "prepared") cur.prepared++; else cur.unverified++;
    evidenceByLead.set(e.lead_id, cur);
  }

  // Real appointments only: never test rows, test profiles or internal accounts.
  const realAppointments = input.appointments.filter((a) =>
    CONFIRMED_APPT.has(String(a.status)) &&
    !(a.contractor_id && testContractorIds.has(a.contractor_id)) &&
    !(a.homeowner_user_id && reg.users.has(a.homeowner_user_id)));

  const apptProof = (rows: AppointmentRow[]): Proof => {
    if (rows.length === 0) return NONE;
    const dated = rows.map((r) => r.scheduled_at).filter(Boolean).sort() as string[];
    return { state: "verified", at: dated[0] ?? null, count: rows.length };
  };

  /* ---- entrepreneurs: contractor_leads + company inquiries stored in leads ---- */
  type Ent = { ref: SourceRef; lead?: ContractorLeadRow; inquiry?: HomeownerLeadRow };
  const ents: Ent[] = [];
  for (const l of input.contractorLeads) {
    const why = contractorLeadExclusion(l, reg, testContractorIds);
    if (why) { exclude(why); continue; }
    ents.push({ ref: { table: "contractor_leads", id: l.id }, lead: l });
  }
  const homeownerRows: HomeownerLeadRow[] = [];
  for (const h of input.homeownerLeads) {
    const p = h.payload ?? {};
    const prof = h.owner_profile_id ? profileByAny.get(h.owner_profile_id) : undefined;
    const why = TEST_META_KEYS.some((k) => truthy(p[k])) || /synthetic|e2e|test/i.test(String(p.source ?? ""))
      ? "test_flag"
      : contactExclusion(reg, {
          emails: [p.email, prof?.email], phones: [p.phone, prof?.phone],
          userIds: [h.owner_profile_id, prof?.user_id], company: p.company_name,
        });
    if (why) { exclude(why); continue; }
    if (p.company_name) ents.push({ ref: { table: "leads", id: h.id }, inquiry: h });
    else homeownerRows.push(h);
  }

  const entKeys = (e: Ent): string[] => {
    const k: string[] = [];
    if (e.lead) {
      const l = e.lead; const m = l.metadata_json ?? {};
      if (l.contractor_id) k.push(`c:${l.contractor_id}`);
      for (const p of [l.source_prospect_id, m.contractor_prospect_id]) if (p) k.push(`p:${p}`);
      for (const p of [m.verified_prospect_id]) if (p) k.push(`vp:${p}`);
      for (const v of [l.email, l.email_normalized]) { const x = emailKey(v); if (x) k.push(`e:${x}`); }
      for (const v of [l.phone_e164, l.phone_normalized, l.phone, l.mobile_phone]) { const x = phoneKey(v); if (x) k.push(`t:${x}`); }
      for (const v of [l.official_domain, l.website_normalized]) { const x = domainKey(v); if (x) k.push(`d:${x}`); }
      const n = textKey(l.company_name_normalized ?? l.company_name ?? l.business_name); const c = textKey(l.city);
      if (n && n.length >= 4 && c) k.push(`n:${n}|${c}`);
    } else if (e.inquiry) {
      const p = e.inquiry.payload ?? {};
      const x = emailKey(p.email); if (x) k.push(`e:${x}`);
      const t = phoneKey(p.phone); if (t) k.push(`t:${t}`);
      const d = domainKey(p.website); if (d) k.push(`d:${d}`);
    }
    return k;
  };

  // A contact detail carried by more than MAX_NAMES_PER_CONTACT different
  // company names is a broker, directory or placeholder contact, not a
  // company: it never merges records (hard ids and company+city still do).
  const entName = (e: Ent) => textKey(e.lead?.company_name ?? e.lead?.business_name ?? e.inquiry?.payload?.company_name) ?? "";
  const namesByKey = new Map<string, Set<string>>();
  for (const e of ents) for (const k of entKeys(e)) {
    if (!/^[etd]:/.test(k)) continue;
    namesByKey.set(k, (namesByKey.get(k) ?? new Set()).add(entName(e)));
  }
  const shared = new Set([...namesByKey].filter(([, n]) => n.size > MAX_NAMES_PER_CONTACT).map(([k]) => k));
  audit.sharedContactsIgnored = shared.size;
  const dedupeKeys = (e: Ent) => entKeys(e).filter((k) => !shared.has(k));

  const records: SalesRecord[] = [];
  const rank = (e: Ent) => {
    const l = e.lead;
    return [l ? 1 : 0, l && !l.archived_at ? 1 : 0, l?.contractor_id ? 1 : 0, l?.next_follow_up_at || l?.assigned_admin_id ? 1 : 0, l?.updated_at ?? l?.created_at ?? ""];
  };
  for (const g of groupByKeys(ents, dedupeKeys)) {
    g.sort((a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? -1 : 1; return 0; });
    if (g.length > 1) { audit.duplicateGroups++; audit.duplicatesMerged += g.length - 1; }
    const leads = g.map((e) => e.lead).filter(Boolean) as ContractorLeadRow[];
    const head = g[0];
    const contractorIds = [...new Set(leads.map((l) => l.contractor_id).filter(Boolean) as string[])];
    const linked = contractorIds.map((id) => contractorById.get(id)).filter(Boolean) as ContractorRow[];

    let profile: Proof = NONE;
    if (linked.length) {
      const active = linked.find((c) => c.is_published || ["activated", "active"].includes(String(c.activation_status)));
      const c = active ?? linked[0];
      profile = { state: "verified", at: (active ? c.published_at : null) ?? c.created_at };
    } else if (leads.some((l) => l.profile_active_at || ["active", "created", "published"].includes(String(l.profile_status)))) {
      profile = { state: "to_verify", at: null };
    }
    let payment: Proof = NONE;
    const pay = contractorIds.map((id) => input.verifiedPayments[id]).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (pay) payment = { state: "verified", at: pay.date, cents: pay.cents };
    else if (leads.some((l) => l.paid_at || l.payment_status === "paid")) payment = { state: "to_verify", at: null };
    const appointment = apptProof(realAppointments.filter((a) => a.contractor_id && contractorIds.includes(a.contractor_id)));

    const contacts = { executed: 0, prepared: 0, failed: 0, unverified: 0 };
    for (const l of leads) { const ev = evidenceByLead.get(l.id); if (ev) { contacts.executed += ev.executed; contacts.prepared += ev.prepared; contacts.failed += ev.failed; contacts.unverified += ev.unverified; } }

    const l = head.lead;
    const p = head.inquiry?.payload ?? {};
    const sc = (l?.metadata_json ?? p)?.suivi_commercial ?? {};
    const archived = leads.length > 0 && leads.every((x) => !!x.archived_at);
    const converted = [profile, payment, appointment].some((x) => x.state === "verified");
    const lastContactAt = leads.map((x) => x.last_contacted_at).filter(Boolean).sort().pop() ?? null;
    const status: WorkStatus = archived ? "archived"
      : leads.some((x) => x.do_not_contact || x.unsubscribed_at) ? "do_not_contact"
      : converted ? "converted"
      : lastContactAt || contacts.executed > 0 || leads.some((x) => ["contacted"].includes(String(x.contact_status)) || x.lead_status === "contacted") ? "contacted"
      : "to_contact";
    if (archived) audit.archivedKept++;

    records.push({
      key: `${head.ref.table}:${head.ref.id}`,
      audience: "entrepreneur",
      source: head.ref,
      sources: g.map((e) => e.ref),
      sourceLabel: first(l?.source_type, p.source ? String(p.source) : null),
      name: first(l?.company_name, l?.business_name, p.company_name, l?.full_name) ?? "—",
      contactName: first(l?.full_name, [l?.first_name, l?.last_name].filter(Boolean).join(" ") || null, p.contact_name),
      email: first(l?.email, ...leads.map((x) => x.email), p.email),
      phone: first(l?.phone_e164, l?.phone, l?.mobile_phone, ...leads.map((x) => x.phone_e164 ?? x.phone), p.phone),
      city: first(l?.city, ...leads.map((x) => x.city), head.inquiry?.city),
      service: first(l?.category_primary, l?.trade, ...leads.map((x) => x.category_primary ?? x.trade), p.primary_service),
      qualification: first(l?.lead_status, head.inquiry?.status),
      status,
      priority: l?.priority_level ? l.priority_level.toUpperCase() : null,
      ownerId: first(l?.assigned_admin_id, ...leads.map((x) => x.assigned_admin_id), sc.owner_id),
      affiliateId: first(l?.assigned_affiliate_id, ...leads.map((x) => x.assigned_affiliate_id)),
      nextAction: first(sc.next_action),
      dueAt: first(l?.next_follow_up_at, ...leads.map((x) => x.next_follow_up_at), sc.due_at),
      lastContactAt,
      createdAt: leads.map((x) => x.created_at).sort()[0] ?? head.inquiry!.created_at,
      updatedAt: l?.updated_at ?? null,
      archived,
      contractorIds,
      prospectIds: [...new Set(leads.flatMap((x) => [x.source_prospect_id, x.metadata_json?.contractor_prospect_id]).filter(Boolean) as string[])],
      verifiedProspectIds: [...new Set(leads.map((x) => x.metadata_json?.verified_prospect_id).filter(Boolean) as string[])],
      contacts,
      conversions: { profile, appointment, payment },
      siblingProjects: 0,
      // A row waiting in the outreach queue is never edited from this view.
      editable: !leads.some((x) => isAutomationQueued(x.pipeline_status)),
    });
  }

  /* ---- homeowners: one record per project; only exact resubmissions merge ---- */
  type Home = { ref: SourceRef; ownerId: string | null; row?: HomeownerLeadRow; req?: ProjectRequestRow };
  const homes: Home[] = homeownerRows.map((h) => ({ ref: { table: "leads", id: h.id }, ownerId: h.owner_profile_id, row: h }));
  for (const r of input.projectRequests) {
    const prof = r.user_id ? profileByAny.get(r.user_id) : undefined;
    const why = contactExclusion(reg, { emails: [prof?.email], phones: [prof?.phone], userIds: [r.user_id] });
    if (why) { exclude(why); continue; }
    homes.push({ ref: { table: "project_requests", id: r.id }, ownerId: r.user_id, req: r });
  }
  const perOwner = new Map<string, number>();
  const homeGroups = groupByKeys(homes, (h) => {
    const r = h.row;
    // Same address/service alone never proves a duplicate project. Only an
    // explicit source relationship may collapse a resubmission.
    if (!r) return h.req ? [`request:${h.req.id}`] : [];
    if (r.payload?.project_request_id) return [`request:${r.payload.project_request_id}`];
    return [`lead:${r.payload?.duplicate_of ?? r.id}`];
  });
  for (const g of homeGroups) if (g[0].ownerId) perOwner.set(g[0].ownerId, (perOwner.get(g[0].ownerId) ?? 0) + 1);
  for (const g of homeGroups) {
    g.sort((a, b) => (b.row?.created_at ?? b.req!.created_at).localeCompare(a.row?.created_at ?? a.req!.created_at));
    if (g.length > 1) { audit.duplicateGroups++; audit.duplicatesMerged += g.length - 1; }
    const head = g[0]; const r = head.row; const q = head.req;
    const prof = head.ownerId ? profileByAny.get(head.ownerId) : undefined;
    const ids = new Set(g.map((x) => x.ref.id));
    const confirmed = apptProof(realAppointments.filter((a) => a.lead_id && ids.has(a.lead_id)));
    const declared = g.some((x) => x.row?.booked_at || /booked/.test(String(x.row?.status ?? "")));
    const appointment: Proof = confirmed.state === "verified" ? confirmed : declared ? { state: "to_verify", at: null } : NONE;
    const sc = r?.payload?.suivi_commercial ?? {};
    records.push({
      key: `${head.ref.table}:${head.ref.id}`,
      audience: "proprietaire",
      source: head.ref,
      sources: g.map((x) => x.ref),
      sourceLabel: r ? String(r.payload?.source ?? "") || null : "project_requests",
      name: first(prof?.full_name, r?.payload?.contact_name) ?? "—",
      contactName: null,
      email: first(prof?.email, r?.payload?.email),
      phone: first(prof?.phone, r?.payload?.phone),
      city: first(r?.city, prof?.city),
      service: first(r?.project_category, r?.specialty_needed, r?.intent, q?.intent),
      qualification: first(r?.matching_status, q?.status),
      status: appointment.state === "verified" ? "converted" : r?.assigned_contractor_id ? "in_progress" : "to_contact",
      priority: r?.urgency ? String(r.urgency).toUpperCase() : null,
      ownerId: first(sc.owner_id),
      affiliateId: null,
      nextAction: first(sc.next_action),
      dueAt: first(sc.due_at),
      lastContactAt: null,
      createdAt: g.map((x) => x.row?.created_at ?? x.req!.created_at).sort()[0],
      updatedAt: q?.updated_at ?? null,
      archived: false,
      contractorIds: r?.assigned_contractor_id ? [r.assigned_contractor_id] : [],
      prospectIds: [], verifiedProspectIds: [],
      contacts: { executed: 0, prepared: 0, failed: 0, unverified: 0 },
      conversions: { profile: NONE, appointment, payment: NONE },
      siblingProjects: head.ownerId ? (perOwner.get(head.ownerId) ?? 1) - 1 : 0,
      editable: head.ref.table === "leads",
    });
  }

  return { records, audit };
}

/* ------------------------------ filters / KPI ----------------------------- */

export type DueFilter = "all" | "overdue" | "today" | "week" | "none";
export interface SalesFilters {
  q?: string; city?: string; service?: string; qualification?: string;
  status?: string; priority?: string; owner?: string; due?: DueFilter;
}

const DAY = 86_400_000;
export function dueBucket(dueAt: string | null, now: Date): Exclude<DueFilter, "all"> | "later" {
  if (!dueAt) return "none";
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const t = new Date(dueAt).getTime();
  if (t < start.getTime()) return "overdue";
  if (t < start.getTime() + DAY) return "today";
  if (t < start.getTime() + 7 * DAY) return "week";
  return "later";
}

export function applyFilters(rows: SalesRecord[], f: SalesFilters, now = new Date(), me: string | null = null): SalesRecord[] {
  const q = textKey(f.q);
  const qDigits = String(f.q ?? "").replace(/\D/g, "");
  return rows.filter((r) => {
    if (q) {
      const hay = textKey([r.name, r.contactName, r.email, r.city, r.service].filter(Boolean).join(" ")) ?? "";
      const tel = String(r.phone ?? "").replace(/\D/g, "");
      if (!hay.includes(q) && !(qDigits.length >= 3 && tel.includes(qDigits))) return false;
    }
    if (f.city && textKey(r.city) !== f.city) return false;
    if (f.service && textKey(r.service) !== f.service) return false;
    if (f.qualification && r.qualification !== f.qualification) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.priority && r.priority !== f.priority) return false;
    if (f.owner) {
      if (f.owner === "none") { if (r.ownerId || r.affiliateId) return false; }
      else if (f.owner === "me") { if (!me || r.ownerId !== me) return false; }
      else if (r.ownerId !== f.owner) return false;
    }
    if (f.due && f.due !== "all") {
      const b = dueBucket(r.dueAt, now);
      if (f.due === "week") { if (!["overdue", "today", "week"].includes(b)) return false; }
      else if (b !== f.due) return false;
    }
    return true;
  });
}

/** Work lists never contain archived records; conversions keep them. */
export const workList = (rows: SalesRecord[], audience?: Audience) =>
  rows.filter((r) => !r.archived && (!audience || r.audience === audience));

export function facet(rows: SalesRecord[], pick: (r: SalesRecord) => string | null, normalize = false): { value: string; label: string; n: number }[] {
  const m = new Map<string, { label: string; n: number }>();
  for (const r of rows) {
    const raw = pick(r); if (!raw) continue;
    const key = normalize ? textKey(raw)! : raw; if (!key) continue;
    const cur = m.get(key); if (cur) cur.n++; else m.set(key, { label: raw, n: 1 });
  }
  return [...m.entries()].map(([value, v]) => ({ value, ...v })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

export interface SalesKpis {
  entrepreneurs: number; proprietaires: number;
  overdue: number; today: number; unassigned: number; noNextAction: number;
  profiles: number; appointments: number; payments: number; paymentsCents: number;
  toVerify: number; contactsExecuted: number; contactsPrepared: number; contactsUnverified: number;
}

export function computeKpis(rows: SalesRecord[], now = new Date()): SalesKpis {
  const work = workList(rows);
  const open = work.filter((r) => r.status !== "converted" && r.status !== "do_not_contact");
  const proofs = rows.flatMap((r) => Object.values(r.conversions));
  return {
    entrepreneurs: work.filter((r) => r.audience === "entrepreneur").length,
    proprietaires: work.filter((r) => r.audience === "proprietaire").length,
    overdue: open.filter((r) => dueBucket(r.dueAt, now) === "overdue").length,
    today: open.filter((r) => dueBucket(r.dueAt, now) === "today").length,
    unassigned: open.filter((r) => !r.ownerId && !r.affiliateId).length,
    noNextAction: open.filter((r) => !r.dueAt && !r.nextAction).length,
    profiles: rows.filter((r) => r.conversions.profile.state === "verified").length,
    appointments: rows.reduce((s, r) => s + (r.conversions.appointment.state === "verified" ? r.conversions.appointment.count ?? 1 : 0), 0),
    payments: rows.filter((r) => r.conversions.payment.state === "verified").length,
    paymentsCents: rows.reduce((s, r) => s + (r.conversions.payment.state === "verified" ? r.conversions.payment.cents ?? 0 : 0), 0),
    toVerify: proofs.filter((p) => p.state === "to_verify").length,
    contactsExecuted: rows.reduce((s, r) => s + r.contacts.executed, 0),
    contactsPrepared: rows.reduce((s, r) => s + r.contacts.prepared, 0),
    contactsUnverified: rows.reduce((s, r) => s + r.contacts.unverified, 0),
  };
}

/** Today's queue: overdue first, then due today, then high priority without owner. */
export function myDay(rows: SalesRecord[], now = new Date(), me: string | null = null): SalesRecord[] {
  const order = { overdue: 0, today: 1 } as Record<string, number>;
  return workList(rows)
    .filter((r) => r.status !== "converted" && r.status !== "do_not_contact")
    .filter((r) => !me || !r.ownerId || r.ownerId === me)
    .filter((r) => {
      const b = dueBucket(r.dueAt, now);
      return b === "overdue" || b === "today" || (r.priority === "HIGH" && !r.ownerId && !r.affiliateId && !r.dueAt);
    })
    .sort((a, b) => (order[dueBucket(a.dueAt, now)] ?? 2) - (order[dueBucket(b.dueAt, now)] ?? 2)
      || String(a.dueAt ?? "").localeCompare(String(b.dueAt ?? "")));
}

/* -------------------------------- persistence ----------------------------- */

export const NEXT_ACTIONS = ["call", "email_manual", "meeting", "send_documents", "wait_reply", "verify_data", "none"] as const;
export type NextAction = (typeof NEXT_ACTIONS)[number];

export interface FollowupEdit { ownerId: string | null; nextAction: string | null; dueAt: string | null }

/**
 * The ONLY columns this view may write. Statuses, pipeline, contact and
 * consent fields are never touched: they feed automations.
 */
/**
 * `ready_for_outreach` is the status the enrolment triggers of contractor_leads act on.
 * Rows in that state stay read-only here, and the follow-up patch may only ever carry the
 * three columns below, so this view can never start or re-arm a sequence.
 */
export const AUTOMATION_QUEUE_STATUS = "ready_for_outreach";
export const isAutomationQueued = (status: string | null | undefined) =>
  String(status ?? "").trim().toLowerCase() === AUTOMATION_QUEUE_STATUS;
export const FOLLOWUP_COLUMNS: Record<"contractor_leads" | "leads", readonly string[]> = {
  contractor_leads: ["assigned_admin_id", "metadata_json", "next_follow_up_at"],
  leads: ["payload"],
};
export function assertSafeFollowupPatch(table: SourceTable, patch: Record<string, unknown>) {
  const allowed = FOLLOWUP_COLUMNS[table as "contractor_leads" | "leads"];
  if (!allowed) throw new Error("read_only_source");
  const extra = Object.keys(patch).filter((k) => !allowed.includes(k));
  if (extra.length) throw new Error(`unsafe_followup_column:${extra.join(",")}`);
}

export function buildFollowupPatch(
  table: SourceTable, current: SalesMetadata | null, edit: FollowupEdit, actorId: string | null, nowIso: string,
) {
  const stamp = { next_action: edit.nextAction && edit.nextAction !== "none" ? edit.nextAction : null, updated_at: nowIso, updated_by: actorId };
  if (table === "contractor_leads") {
    return {
      assigned_admin_id: edit.ownerId,
      next_follow_up_at: edit.dueAt,
      metadata_json: { ...(current ?? {}), suivi_commercial: stamp },
    };
  }
  if (table === "leads") {
    return { payload: { ...(current ?? {}), suivi_commercial: { ...stamp, owner_id: edit.ownerId, due_at: edit.dueAt } } };
  }
  throw new Error("read_only_source");
}
