// @vitest-environment node
// Garantie UNPRO et rachat externe : contrat de public.referral_benefit éprouvé dans une base isolée (aucune donnée réelle).
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const dir = "drizzle/migrations";
const find = (re: RegExp) => readdirSync(dir).find((f) => re.test(f));
const base = readFileSync(`${dir}/0038_contractor_lead_referrals.sql`, "utf8");
const reciprocal = readFileSync(`${dir}/${find(/reciprocal_referral.*\.sql$/)}`, "utf8");
const migration = readFileSync(process.env.RB_SQL ?? `${dir}/${find(/referral_benefit.*\.sql$/)}`, "utf8");

const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const ISSUER = id(1), OWNER = id(2), RECIPIENT = id(3), ADMIN = id(4), STRANGER = id(5), QA = id(6);
const C_ISSUER = id(7), C_RECIPIENT = id(8), C_QA = id(9);
const REF = "LR-AAAA1111", REF2 = "LR-BBBB2222", REF3 = "LR-CCCC3333";
const REASON = "Rendez-vous synthétique non compatible avec nos services.";
const NOTE = "Preuve vérifiée manuellement.";
let db: PGlite;
let seq = 0;

async function as(uid: string | null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE authenticated`);
}
async function rb<T = any>(uid: string, action: string, ref = "", data: unknown = {}): Promise<T> {
  await as(uid);
  return (await db.query<{ r: T }>("SELECT public.referral_benefit($1,$2,$3::jsonb) AS r", [action, ref, JSON.stringify(data)])).rows[0].r;
}
async function rr<T = any>(uid: string, action: string, ref: string, value = ""): Promise<T> {
  await as(uid);
  return (await db.query<{ r: T }>("SELECT public.reciprocal_referral($1,$2,$3) AS r", [action, ref, value])).rows[0].r;
}
async function root<T = any>(sql: string, args: unknown[] = []) {
  await db.exec("RESET ROLE");
  return (await db.query<T>(sql, args)).rows;
}
async function appointment(homeowner = OWNER, contractor = C_ISSUER, status = "confirmed", created = "now()") {
  return (await root<{ id: string }>(
    `INSERT INTO public.appointments(homeowner_user_id, contractor_id, status, created_at, scheduled_at, project_category)
     VALUES ($1,$2,$3,${created},${created},'isolation') RETURNING id`, [homeowner, contractor, status]))[0].id;
}
async function referral(reference: string, o: Record<string, unknown> = {}) {
  const v = { client_email: "owner@example.test", client_phone: "514 555-0100", status: "accepted", is_synthetic: false, contractor: C_ISSUER, by: ISSUER, ...o };
  await root(
    `INSERT INTO public.contractor_lead_referrals(reference, contractor_id, submitted_by, idempotency_key, dedupe_hash, client_name,
       client_phone, client_email, city_or_postal, service_requested, project_description, transfer_reason, attestation_text, attestation_version, status, is_synthetic)
     VALUES ($1,$2,$3,$1,$1,'Client synthétique',$4,$5,'Laval','Isolation','Projet synthétique de test.','out_of_territory','x','v1',$6,$7)`,
    [reference, v.contractor, v.by, v.client_phone, v.client_email, v.status, v.is_synthetic]);
}
/** Preuve de paiement : ligne du registre + événement Stripe signé. */
async function paid(contractor: string, o: Record<string, unknown> = {}) {
  const v = { livemode: true, subtotal: "35000", offer: "entry_activation_350", at: "now() - interval '1 day'", action: "entry_activation_350_paid", ...o };
  const n = ++seq, sid = `cs_${n}`, evt = `evt_${n}`, pi = `pi_${n}`;
  await root(`INSERT INTO public.stripe_webhook_events(stripe_event_id, event_type, session_id, payment_intent_id, livemode, payload)
              VALUES ($1,'checkout.session.completed',$2,$3,$4,$5::jsonb)`,
    [evt, sid, pi, v.livemode, JSON.stringify({ data: { object: { payment_status: "paid", currency: "cad", amount_subtotal: Number(v.subtotal), payment_intent: pi, metadata: { offer: v.offer } } } })]);
  await root(`INSERT INTO public.contractor_activation_ledger(contractor_id, action, source, metadata, created_at)
              VALUES ($1,$2,'stripe_webhook',$3::jsonb,${v.at})`,
    [contractor, v.action, JSON.stringify({ stripe_event_id: evt, stripe_session_id: sid, livemode: String(v.livemode) })]);
  return { sid, pi };
}
const guarantee = async (ref = REF, appt?: string) => rb(ISSUER, "request", ref, { kind: "guarantee", reason: REASON, appointment_id: appt ?? await appointment() });
const buyback = (ref = REF, o: Record<string, unknown> = {}) => rb(ISSUER, "request", ref, { kind: "buyback", reason: REASON, platform: "Plateforme Test", proof: "INV-2026-0001", paid_cents: 12500, ...o });
/** Consentement du propriétaire puis rendez-vous lié par 0073 avec une autre entreprise. */
async function consentAndBook(ref = REF, status = "completed") {
  await rr(OWNER, "consent", ref);
  const appt = await appointment(OWNER, C_RECIPIENT, "confirmed", "now() + interval '1 minute'");
  await rr(ADMIN, "book", ref, appt);
  if (status !== "confirmed") await root("UPDATE public.appointments SET status = $2 WHERE id = $1", [appt, status]);
  return appt;
}

beforeEach(async () => {
  db = new PGlite();
  seq = 0;
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email varchar, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz, raw_user_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated' $$;
    GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated;
    CREATE TYPE public.app_role AS ENUM ('homeowner','contractor','admin','partner','affiliate');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
    CREATE TABLE public.contractors(id uuid PRIMARY KEY, user_id uuid, created_at timestamptz NOT NULL DEFAULT now());
    GRANT SELECT ON public.contractors TO authenticated;
    CREATE TABLE public.appointments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homeowner_user_id uuid NOT NULL,
      contractor_id uuid NOT NULL REFERENCES public.contractors(id), status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      scheduled_at timestamptz, project_category text, notes text);
    CREATE TABLE public.contractor_activation_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, action text, source text,
      metadata jsonb, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.stripe_webhook_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), stripe_event_id text, event_type text, session_id text,
      payment_intent_id text, livemode boolean, payload jsonb);
  `);
  await db.exec(base);
  await db.exec(reciprocal);
  await db.exec(migration);
  const users: [string, string, string | null][] = [
    [ISSUER, "issuer@example.test", null], [OWNER, "Owner@Example.test", null], [RECIPIENT, "recipient@example.test", null],
    [ADMIN, "admin@example.test", null], [STRANGER, "stranger@example.test", "+1 (514) 555-0100"], [QA, "e2e+x@unpro.ca", null]];
  for (const [u, email, phone] of users) {
    await db.query("INSERT INTO auth.users(id,email,email_confirmed_at,phone,phone_confirmed_at) VALUES ($1,$2,now(),$3,CASE WHEN $3::text IS NULL THEN NULL ELSE now() END)", [u, email, phone]);
  }
  await db.query("INSERT INTO public.user_roles VALUES ($1,'admin')", [ADMIN]);
  await db.query("INSERT INTO public.contractors(id,user_id) VALUES ($1,$2),($3,$4),($5,$6)", [C_ISSUER, ISSUER, C_RECIPIENT, RECIPIENT, C_QA, QA]);
  await referral(REF);
  await paid(C_ISSUER);
});

describe("referral_benefit", () => {
  it("is reserved to signed-in callers and rejects unknown actions and malformed input", async () => {
    await as(null);
    await expect(db.query("SELECT public.referral_benefit('overview')")).rejects.toThrow(/RB_AUTH_REQUIRED/);
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(db.query("SELECT public.referral_benefit('overview')")).rejects.toThrow(/permission denied/);
    await expect(rb(ISSUER, "delete")).rejects.toThrow(/RB_INVALID_ACTION/);
    await expect(rb(ISSUER, "overview", REF)).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ISSUER, "request", REF, { kind: "gift", reason: REASON })).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ISSUER, "request", REF, { kind: "guarantee", reason: "court", appointment_id: await appointment() })).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ISSUER, "request", REF, { kind: "guarantee", reason: REASON, appointment_id: await appointment(), email: "x@example.test" })).rejects.toThrow(/RB_INVALID_INPUT/);
    await as(ISSUER);
    for (const t of ["contractor_referral_benefit_claims", "contractor_referral_benefit_events"]) {
      await expect(db.query(`SELECT * FROM public.${t}`)).rejects.toThrow(/permission denied/);
    }
    await expect(db.query("SELECT public.rb_live_profile_350($1)", [C_ISSUER])).rejects.toThrow(/permission denied/);
  });

  it("requires strict LIVE proof of a paid, active, unrefunded and undisputed 350 profile", async () => {
    expect((await rb(ISSUER, "overview")).eligible).toBe(true);
    expect((await rb(STRANGER, "overview"))).toEqual({ eligible: false, appointments: [], claims: [] });
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(false);
    await paid(C_RECIPIENT, { livemode: false });
    await paid(C_RECIPIENT, { at: "now() - interval '13 months'" });
    await paid(C_RECIPIENT, { subtotal: "100" });
    await paid(C_RECIPIENT, { offer: "free_year" });
    await paid(C_RECIPIENT, { action: "free_year_activated" });
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(false);
    const refunded = await paid(C_RECIPIENT);
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(true);
    await root("INSERT INTO public.contractor_activation_ledger(contractor_id, action, source, metadata) VALUES ($1,'deactivated','stripe_webhook',$2::jsonb)",
      [C_RECIPIENT, JSON.stringify({ stripe_session_id: refunded.sid })]);
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(false);
    const disputed = await paid(C_RECIPIENT);
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(true);
    await root("INSERT INTO public.stripe_webhook_events(stripe_event_id, event_type, livemode, payload) VALUES ('evt_d','charge.dispute.created',true,$1::jsonb)",
      [JSON.stringify({ data: { object: { payment_intent: disputed.pi } } })]);
    expect((await rb(RECIPIENT, "overview")).eligible).toBe(false);
    await paid(C_QA);
    expect((await rb(QA, "overview")).eligible).toBe(false);
    await referral(REF2, { contractor: C_RECIPIENT, by: RECIPIENT });
    await expect(rb(RECIPIENT, "request", REF2, { kind: "buyback", reason: REASON, platform: "Plateforme", proof: "A-100", paid_cents: 100 })).rejects.toThrow(/RB_NOT_ELIGIBLE/);
  });

  it("returns only the caller company's recent held appointments and claims, without contact details", async () => {
    const mine = await appointment();
    await appointment(OWNER, C_ISSUER, "requested");
    await appointment(OWNER, C_ISSUER, "completed", "now() - interval '13 months'");
    await appointment(OWNER, C_RECIPIENT);
    expect(await guarantee(REF, mine)).toEqual({ status: "pending" });
    const o = await rb(ISSUER, "overview");
    expect(o.appointments).toHaveLength(1);
    expect(Object.keys(o.appointments[0]).sort()).toEqual(["id", "project_category", "scheduled_at"]);
    expect(o.appointments[0]).toMatchObject({ id: mine, project_category: "isolation" });
    expect(o.claims).toEqual([{ reference: REF, kind: "guarantee", status: "pending", appointment_id: mine, platform: null, proof: null,
      paid_cents: null, credit_cents: null, reason: REASON, decision: null }]);
    expect(JSON.stringify(o)).not.toMatch(/example\.test|555/);
    expect((await rb(RECIPIENT, "overview")).claims).toEqual([]);
    expect((await rb(OWNER, "overview")).claims).toEqual([]);
    expect((await rb(ADMIN, "overview")).claims).toHaveLength(1);
  });

  it("accepts a guarantee only for a real held appointment of the issuer with the same verified owner, once", async () => {
    await expect(guarantee("LR-ZZZZ9999")).rejects.toThrow(/RB_NOT_FOUND/);
    await referral(REF2, { contractor: C_RECIPIENT, by: RECIPIENT });
    await expect(guarantee(REF2)).rejects.toThrow(/RB_NOT_FOUND/);
    await expect(rb(ISSUER, "request", REF, { kind: "guarantee", reason: REASON })).rejects.toThrow(/RB_INVALID_INPUT/);
    for (const bad of [await appointment(OWNER, C_RECIPIENT), await appointment(OWNER, C_ISSUER, "requested"), await appointment(RECIPIENT),
      await appointment(ISSUER), id(0)]) {
      await expect(guarantee(REF, bad)).rejects.toThrow(/RB_APPOINTMENT_INVALID/);
    }
    await root("UPDATE auth.users SET email_confirmed_at = NULL WHERE id = $1", [OWNER]);
    await expect(guarantee()).rejects.toThrow(/RB_APPOINTMENT_INVALID/);
    // Téléphone confirmé identique après normalisation.
    const byPhone = await appointment(STRANGER);
    expect(await guarantee(REF, byPhone)).toEqual({ status: "pending" });
    await expect(guarantee()).rejects.toThrow(/RB_CLAIM_EXISTS/);
    await referral(REF3);
    await expect(guarantee(REF3, byPhone)).rejects.toThrow(/RB_APPOINTMENT_TAKEN/);
    for (const [ref, o] of [["LR-SYNT0001", { is_synthetic: true }], ["LR-REFU0001", { status: "refused" }]] as const) {
      await referral(ref, o);
      await expect(guarantee(ref, await appointment(STRANGER))).rejects.toThrow(/RB_NOT_ELIGIBLE/);
    }
    await root("UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1", [OWNER]);
    await referral("LR-DECL0001");
    await rr(OWNER, "decline", "LR-DECL0001");
    await expect(buyback("LR-DECL0001")).rejects.toThrow(/RB_NOT_ELIGIBLE/);
  });

  it("accepts a buyback only with a platform, a unique receipt number and a positive whole amount in cents", async () => {
    for (const bad of [{ platform: "" }, { platform: "https://exemple.test" }, { proof: "https://exemple.test/recu" }, { proof: "client@example.test" },
      { proof: "514-555-0100" }, { proof: "" }, { paid_cents: 0 }, { paid_cents: -5 }, { paid_cents: 12.5 }, { paid_cents: "12500" },
      { appointment_id: id(0) }]) {
      await expect(buyback(REF, bad)).rejects.toThrow(/RB_INVALID_INPUT/);
    }
    expect(await buyback()).toEqual({ status: "pending" });
    await expect(buyback()).rejects.toThrow(/RB_CLAIM_EXISTS/);
    await referral(REF2);
    await expect(buyback(REF2, { platform: "plateforme  test", proof: "inv-2026-0001" })).rejects.toThrow(/RB_PROOF_TAKEN/);
    expect(await buyback(REF2, { platform: "Autre Plateforme" })).toEqual({ status: "pending" });
    expect((await rb(ISSUER, "overview")).claims.map((x: any) => x.reference)).toEqual(expect.arrayContaining([REF, REF2]));
  });

  it("never combines with the 0073 referral credit, in either direction", async () => {
    await consentAndBook(REF, "confirmed");
    await rr(ADMIN, "sign", REF, "CT-2026-001");
    await buyback();
    await expect(rr(ADMIN, "grant", REF)).rejects.toThrow(/RB_CUMUL_FORBIDDEN/);
    await expect(root("UPDATE public.contractor_lead_referrals SET credit_status = 'granted' WHERE reference = $1", [REF])).rejects.toThrow(/RB_CUMUL_FORBIDDEN|RR_CREDIT_GRANT_REQUIRES_RPC/);
    await rb(ADMIN, "reject", REF, { decision: "Crédit de référencement retenu." });
    expect((await rr(ADMIN, "grant", REF)).credit_status).toBe("granted");

    await referral(REF2);
    await rr(OWNER, "consent", REF2);
    await rr(ADMIN, "book", REF2, await appointment(OWNER, C_RECIPIENT, "confirmed", "now() + interval '2 minutes'"));
    await rr(ADMIN, "sign", REF2, "CT-2026-002");
    await rr(ADMIN, "grant", REF2);
    await expect(buyback(REF2, { proof: "INV-2026-0002" })).rejects.toThrow(/RB_CUMUL_FORBIDDEN/);
    await expect(root(`INSERT INTO public.contractor_referral_benefit_claims(referral_id, contractor_id, requested_by, kind, reason, platform, proof, paid_cents)
      SELECT id, contractor_id, submitted_by, 'buyback', $2, 'P', 'X-1', 100 FROM public.contractor_lead_referrals WHERE reference = $1`, [REF2, REASON])).rejects.toThrow(/RB_CUMUL_FORBIDDEN/);
  });

  it("approves a guarantee only for an accepted file with the owner's active v1 consent, then redeems it once", async () => {
    await root("UPDATE public.contractor_lead_referrals SET status = 'received' WHERE reference = $1", [REF]);
    const appt = await appointment();
    await guarantee(REF, appt);
    await expect(rb(ISSUER, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_FORBIDDEN/);
    await expect(rb(ADMIN, "approve", REF, {})).rejects.toThrow(/RB_DECISION_REQUIRED/);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_NOT_ELIGIBLE/);
    await root("UPDATE public.contractor_lead_referrals SET status = 'accepted' WHERE reference = $1", [REF]);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_CONSENT_REQUIRED/);
    await rr(OWNER, "consent", REF);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 100 })).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ADMIN, "redeem", REF, { decision: NOTE })).rejects.toThrow(/RB_STATUS_INVALID/);
    // Aucun nouveau rendez-vous ni contrat requis.
    expect(await rb(ADMIN, "approve", REF, { decision: NOTE })).toEqual({ reference: REF, kind: "guarantee", status: "approved", appointment_id: appt,
      platform: null, proof: null, paid_cents: null, credit_cents: null, reason: REASON, decision: NOTE });
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_STATUS_INVALID/);
    await expect(rb(ADMIN, "reject", REF, { decision: NOTE })).rejects.toThrow(/RB_STATUS_INVALID/);
    await expect(rb(ADMIN, "redeem", REF, {})).rejects.toThrow(/RB_DECISION_REQUIRED/);
    expect((await rb(ADMIN, "redeem", REF, { decision: "Crédit utilisé pour un rendez-vous de remplacement." })).status).toBe("redeemed");
    await expect(rb(ADMIN, "redeem", REF, { decision: NOTE })).rejects.toThrow(/RB_STATUS_INVALID/);
    const events = await root<any>("SELECT action, actor_kind, from_status, to_status FROM public.contractor_referral_benefit_events ORDER BY created_at, action");
    expect(events.map((e: any) => e.action).sort()).toEqual(["approve", "redeem", "request"]);
    await expect(root("UPDATE public.contractor_referral_benefit_events SET note = 'x'")).rejects.toThrow(/RB_HISTORY_APPEND_ONLY/);
    await expect(root("DELETE FROM public.contractor_referral_benefit_events")).rejects.toThrow(/RB_HISTORY_APPEND_ONLY/);
  });

  it("blocks approval after a withdrawal, a lost profile proof or a self-referral", async () => {
    await guarantee();
    await rr(OWNER, "consent", REF);
    await rr(OWNER, "withdraw", REF);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_CONSENT_REQUIRED/);
    expect((await rb(ADMIN, "reject", REF, { decision: "Consentement retiré par le propriétaire." })).status).toBe("rejected");

    await referral(REF2);
    await buyback(REF2);
    await consentAndBook(REF2);
    await root("INSERT INTO public.stripe_webhook_events(stripe_event_id, event_type, livemode, payload) VALUES ('evt_r','charge.refunded',true,$1::jsonb)",
      [JSON.stringify({ data: { object: { payment_intent: "pi_1" } } })]);
    await expect(rb(ADMIN, "approve", REF2, { decision: NOTE, credit_cents: 100 })).rejects.toThrow(/RB_NOT_ELIGIBLE/);
  });

  it("approves a buyback up to the amount paid only once the linked new appointment was held, without a signature", async () => {
    await buyback();
    await rr(OWNER, "consent", REF);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 5000 })).rejects.toThrow(/RB_CONSENT_REQUIRED/);
    const appt = await appointment(OWNER, C_RECIPIENT, "confirmed", "now() + interval '1 minute'");
    await rr(ADMIN, "book", REF, appt);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 5000 })).rejects.toThrow(/RB_APPOINTMENT_NOT_COMPLETED/);
    await root("UPDATE public.appointments SET status = 'completed' WHERE id = $1", [appt]);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE })).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 0 })).rejects.toThrow(/RB_INVALID_INPUT/);
    await expect(rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 12501 })).rejects.toThrow(/RB_CREDIT_OVER_CAP/);
    expect(await rb(ADMIN, "approve", REF, { decision: NOTE, credit_cents: 5000 })).toMatchObject({ kind: "buyback", status: "approved", paid_cents: 12500, credit_cents: 5000, appointment_id: null });
    expect((await rr(ADMIN, "list", "")).find((x: any) => x.reference === REF).stage).toBe("booked");
    expect(await rb(ADMIN, "redeem", REF, { decision: "Crédit appliqué manuellement." })).toMatchObject({ status: "redeemed", credit_cents: 5000 });
  });
});
