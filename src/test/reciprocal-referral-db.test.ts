// @vitest-environment node
// Référencement réciproque : contrat de public.reciprocal_referral éprouvé dans une base isolée (aucune donnée réelle).
import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const dir = "drizzle/migrations";
const applied = readdirSync(dir).find((f) => /reciprocal_referral.*\.sql$/.test(f));
const migration = readFileSync(process.env.RR_SQL ?? `${dir}/${applied}`, "utf8");
const base = readFileSync(`${dir}/0038_contractor_lead_referrals.sql`, "utf8");

const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const ISSUER = id(1), OWNER = id(2), RECIPIENT = id(3), ADMIN = id(4), STRANGER = id(5), QA = id(6);
const C_ISSUER = id(7), C_RECIPIENT = id(8), C_QA = id(9);
const REF = "LR-AAAA1111", REF_PHONE = "LR-BBBB2222", REF_SYN = "LR-CCCC3333", REF_REFUSED = "LR-DDDD4444";
let db: PGlite;

async function as(uid: string | null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE authenticated`);
}
async function rr<T = any>(uid: string, action: string, ref: string, value = ""): Promise<T> {
  await as(uid);
  return (await db.query<{ r: T }>("SELECT public.reciprocal_referral($1,$2,$3) AS r", [action, ref, value])).rows[0].r;
}
async function root<T = any>(sql: string, args: unknown[] = []) {
  await db.exec("RESET ROLE");
  return (await db.query<T>(sql, args)).rows;
}
async function appointment(homeowner = OWNER, contractor = C_RECIPIENT, status = "confirmed", created = "now() + interval '1 minute'") {
  return (await root<{ id: string }>(
    `INSERT INTO public.appointments(homeowner_user_id, contractor_id, status, created_at) VALUES ($1,$2,$3,${created}) RETURNING id`,
    [homeowner, contractor, status]))[0].id;
}
async function referral(reference: string, o: Record<string, unknown> = {}) {
  const v = { client_email: "owner@example.test", client_phone: null, status: "accepted", is_synthetic: false, ...o };
  await root(
    `INSERT INTO public.contractor_lead_referrals(reference, contractor_id, submitted_by, idempotency_key, dedupe_hash, client_name,
       client_phone, client_email, city_or_postal, service_requested, project_description, transfer_reason, attestation_text, attestation_version, status, is_synthetic)
     VALUES ($1,$2,$3,$1,$1,'Client synthétique',$4,$5,'Laval','Isolation','Projet synthétique de test.','out_of_territory','x','v1',$6,$7)`,
    [reference, C_ISSUER, ISSUER, v.client_phone, v.client_email, v.status, v.is_synthetic]);
}

beforeEach(async () => {
  db = new PGlite();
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
    CREATE TABLE public.contractors(id uuid PRIMARY KEY, user_id uuid);
    GRANT SELECT ON public.contractors TO authenticated;
    CREATE TABLE public.appointments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homeowner_user_id uuid NOT NULL,
      contractor_id uuid NOT NULL REFERENCES public.contractors(id), status text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
  `);
  await db.exec(base);
  await db.exec(migration);
  const users: [string, string, string | null][] = [
    [ISSUER, "issuer@example.test", null], [OWNER, "Owner@Example.test", "+1 (514) 555-0100"], [RECIPIENT, "recipient@example.test", null],
    [ADMIN, "admin@example.test", null], [STRANGER, "stranger@example.test", null], [QA, "e2e+x@unpro.ca", null]];
  for (const [u, email, phone] of users) {
    await db.query("INSERT INTO auth.users(id,email,email_confirmed_at,phone,phone_confirmed_at) VALUES ($1,$2,now(),$3,CASE WHEN $3::text IS NULL THEN NULL ELSE now() END)", [u, email, phone]);
  }
  await db.query("INSERT INTO public.user_roles VALUES ($1,'admin')", [ADMIN]);
  await db.query("INSERT INTO public.contractors VALUES ($1,$2),($3,$4),($5,$6)", [C_ISSUER, ISSUER, C_RECIPIENT, RECIPIENT, C_QA, QA]);
  await referral(REF);
});

describe("reciprocal_referral", () => {
  it("refuses signed-out callers, unknown actions and callers who are not the verified owner", async () => {
    await as(null);
    await expect(db.query("SELECT public.reciprocal_referral('list','')")).rejects.toThrow(/RR_AUTH_REQUIRED/);
    await expect(rr(OWNER, "delete", REF)).rejects.toThrow(/RR_INVALID_ACTION/);
    for (const uid of [ISSUER, STRANGER, ADMIN]) await expect(rr(uid, "inspect", REF)).rejects.toThrow(/RR_NOT_AVAILABLE/);
    await expect(rr(OWNER, "inspect", "LR-ZZZZ9999")).rejects.toThrow(/RR_NOT_AVAILABLE/);
    await root("UPDATE auth.users SET email_confirmed_at = NULL, phone_confirmed_at = NULL WHERE id = $1", [OWNER]);
    await expect(rr(OWNER, "consent", REF)).rejects.toThrow(/RR_NOT_AVAILABLE/);
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(db.query("SELECT public.reciprocal_referral('list','')")).rejects.toThrow(/permission denied/);
  });

  it("lets the verified owner inspect and consent without exposing contact details", async () => {
    const expected = { stage: "pending", service: "Isolation", city: "Laval", description: "Projet synthétique de test." };
    expect(await rr(OWNER, "inspect", REF)).toEqual(expected);
    expect(await rr(OWNER, "consent", REF)).toEqual({ ...expected, stage: "consented" });
    expect(await rr(OWNER, "consent", REF)).toEqual({ ...expected, stage: "consented" });
    const events = await root<any>("SELECT action, actor_kind, consent_version, consent_text FROM public.contractor_lead_referral_events");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ action: "consent", actor_kind: "owner", consent_version: "reciprocal-referral-consent-v1" });
    expect(events[0].consent_text).toContain("Clara");
  });

  it("matches a confirmed phone exactly after normalisation", async () => {
    await referral(REF_PHONE, { client_email: null, client_phone: "514 555-0100" });
    expect((await rr(OWNER, "inspect", REF_PHONE)).stage).toBe("pending");
    await referral(REF_SYN, { client_email: null, client_phone: "514 555-0199" });
    await expect(rr(OWNER, "inspect", REF_SYN)).rejects.toThrow(/RR_NOT_AVAILABLE/);
  });

  it("makes a refusal or a withdrawal final and blocks any transfer", async () => {
    expect((await rr(OWNER, "decline", REF)).stage).toBe("declined");
    await expect(rr(OWNER, "consent", REF)).rejects.toThrow(/RR_STAGE_INVALID/);
    await expect(rr(ADMIN, "book", REF, await appointment())).rejects.toThrow(/RR_STAGE_INVALID/);
    await expect(rr(ADMIN, "cancel", REF)).rejects.toThrow(/RR_STAGE_INVALID/);
    await referral(REF_PHONE, { client_email: null, client_phone: "5145550100" });
    await rr(OWNER, "consent", REF_PHONE);
    await rr(ADMIN, "book", REF_PHONE, await appointment());
    expect((await rr(OWNER, "withdraw", REF_PHONE)).stage).toBe("withdrawn");
    await expect(rr(ADMIN, "sign", REF_PHONE, "CT-2026-001")).rejects.toThrow(/RR_STAGE_INVALID/);
    await expect(rr(OWNER, "consent", REF_PHONE)).rejects.toThrow(/RR_STAGE_INVALID/);
  });

  it("books only a confirmed, later appointment of the consenting owner with an unrelated company", async () => {
    const early = await appointment(OWNER, C_RECIPIENT, "confirmed", "now() - interval '1 day'");
    await rr(OWNER, "consent", REF);
    await expect(rr(RECIPIENT, "book", REF, await appointment())).rejects.toThrow(/RR_FORBIDDEN/);
    await expect(rr(ADMIN, "book", REF, "not-a-uuid")).rejects.toThrow(/RR_INVALID_INPUT/);
    for (const bad of [early, await appointment(OWNER, C_RECIPIENT, "requested"), await appointment(STRANGER), await appointment(OWNER, C_ISSUER),
      await appointment(OWNER, C_QA), id(0)]) {
      await expect(rr(ADMIN, "book", REF, bad)).rejects.toThrow(/RR_APPOINTMENT_INVALID/);
    }
    const ok = await appointment();
    expect(await rr(ADMIN, "book", REF, ok)).toMatchObject({ reference: REF, stage: "booked", appointment_id: ok });
    await referral(REF_PHONE, { client_email: null, client_phone: "5145550100" });
    await rr(OWNER, "consent", REF_PHONE);
    await expect(rr(ADMIN, "book", REF_PHONE, ok)).rejects.toThrow(/RR_APPOINTMENT_INVALID|RR_APPOINTMENT_TAKEN/);
  });

  it("grants exactly one internal credit after a signed contract, and cancel withdraws it", async () => {
    await rr(OWNER, "consent", REF);
    await rr(ADMIN, "book", REF, await appointment());
    await expect(rr(ADMIN, "grant", REF)).rejects.toThrow(/RR_STAGE_INVALID/);
    await expect(rr(ADMIN, "sign", REF, "")).rejects.toThrow(/RR_INVALID_INPUT/);
    expect(await rr(ADMIN, "sign", REF, "CT-2026-001")).toMatchObject({ stage: "signed", contract_reference: "CT-2026-001", credit_status: "to_evaluate" });
    await expect(rr(ISSUER, "grant", REF)).rejects.toThrow(/RR_FORBIDDEN/);
    expect(await rr(ADMIN, "grant", REF)).toMatchObject({ stage: "signed", credit_status: "granted" });
    await expect(rr(ADMIN, "grant", REF)).rejects.toThrow(/RR_CREDIT_ALREADY_GRANTED/);
    expect(await rr(ADMIN, "cancel", REF)).toMatchObject({ stage: "cancelled", credit_status: "not_granted" });
    await expect(rr(ADMIN, "grant", REF)).rejects.toThrow(/RR_STAGE_INVALID/);
    const actions = (await root<{ action: string }>("SELECT action FROM public.contractor_lead_referral_events ORDER BY created_at, id")).map((e) => e.action).sort();
    expect(actions).toEqual(["book", "cancel", "consent", "grant", "sign"]);
    await expect(root("UPDATE public.contractor_lead_referral_events SET action = 'lose'")).rejects.toThrow(/RR_HISTORY_APPEND_ONLY/);
  });

  it("refuses a duplicate contract reference, synthetic and refused files, and a direct grant outside the RPC", async () => {
    await rr(OWNER, "consent", REF);
    await rr(ADMIN, "book", REF, await appointment());
    await rr(ADMIN, "sign", REF, "CT-2026-001");
    await referral(REF_PHONE, { client_email: null, client_phone: "5145550100" });
    await rr(OWNER, "consent", REF_PHONE);
    await rr(ADMIN, "book", REF_PHONE, await appointment());
    await expect(rr(ADMIN, "sign", REF_PHONE, "ct-2026-001")).rejects.toThrow(/RR_CONTRACT_REFERENCE_TAKEN/);
    expect((await rr(ADMIN, "lose", REF_PHONE)).stage).toBe("lost");

    await referral(REF_SYN, { is_synthetic: true });
    await rr(OWNER, "consent", REF_SYN);
    await expect(rr(ADMIN, "book", REF_SYN, await appointment())).rejects.toThrow(/RR_NOT_ELIGIBLE/);
    await referral(REF_REFUSED, { status: "refused" });
    await expect(rr(OWNER, "consent", REF_REFUSED)).rejects.toThrow(/RR_NOT_AVAILABLE/);
    await expect(rr(ADMIN, "grant", REF_REFUSED)).rejects.toThrow(/RR_NOT_ELIGIBLE/);

    await as(ADMIN);
    await expect(db.query("UPDATE public.contractor_lead_referrals SET credit_status = 'granted' WHERE reference = $1", [REF_SYN])).rejects.toThrow(/RR_CREDIT_GRANT_REQUIRES_RPC/);
    await expect(db.query("SELECT * FROM public.contractor_lead_referral_cases")).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT * FROM public.contractor_lead_referral_events")).rejects.toThrow(/permission denied/);
    await db.query("UPDATE public.contractor_lead_referrals SET credit_status = 'not_granted' WHERE reference = $1", [REF_SYN]);
  });

  it("lists every file for admins, only own references for the issuer and only own appointments for the recipient", async () => {
    await referral(REF_PHONE, { client_email: null, client_phone: "5145550100" });
    await rr(OWNER, "consent", REF);
    const appt = await appointment();
    await rr(ADMIN, "book", REF, appt);
    await rr(ADMIN, "sign", REF, "CT-2026-001");
    await expect(rr(ADMIN, "list", REF)).rejects.toThrow(/RR_INVALID_INPUT/);
    const admin = await rr<any[]>(ADMIN, "list", "");
    expect(admin).toHaveLength(2);
    expect(admin).toContainEqual({ reference: REF, stage: "signed", appointment_id: appt, contract_reference: "CT-2026-001", credit_status: "to_evaluate" });
    const issuer = await rr<any[]>(ISSUER, "list", "");
    expect(issuer).toHaveLength(2);
    expect(issuer).toContainEqual({ reference: REF, stage: "signed", appointment_id: null, contract_reference: null, credit_status: "to_evaluate" });
    expect(await rr(RECIPIENT, "list", "")).toEqual([{ reference: REF, stage: "signed", appointment_id: appt, contract_reference: null, credit_status: null }]);
    expect(await rr(OWNER, "list", "")).toEqual([]);
    expect(await rr(STRANGER, "list", "")).toEqual([]);
  });
});
