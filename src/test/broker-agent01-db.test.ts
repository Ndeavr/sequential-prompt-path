// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const OWNER = "33333333-3333-4333-8333-333333333333";
const ADMIN = "44444444-4444-4444-8444-444444444444";
const PROPERTY = "55555555-5555-4555-8555-555555555555";
const SOURCE = "https://registre.oaciq.com/fr/courtier/TEST01";
const NOTE = "Vérification synthétique du permis et de l’identité dans un test isolé.";
const migration = readFileSync("supabase/staged/broker-agent01/migration.sql", "utf8");
const rollback = readFileSync("supabase/staged/broker-agent01/rollback-before-use.sql", "utf8");
const answers = {
  identity: "Courtier Exemple, Agence Exemple",
  brokerageTypes: "Résidentiel",
  territories: "Laval, Montréal",
  clientFocus: "Acheteurs et vendeurs",
  propertyTypes: "Maisons, copropriétés",
  yearsExperience: "10",
  annualTransactions: "20",
  contractorNetwork: "Réseau déclaré synthétique",
  followup: "Suivi annuel",
  goals: "Accompagner les anciens clients",
  license: "TEST01",
  contact: "https://example.test, semaine en après-midi",
};
type Json = Record<string, unknown>;
let db: PGlite;
let baselineCatalog: Json;

async function as(role: "anon" | "authenticated" | "service_role", uid: string | null = null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role}`);
}

async function rpc<T = Json>(sql: string, args: unknown[] = []): Promise<T> {
  return (await db.query<{ result: T }>(`SELECT ${sql} AS result`, args)).rows[0].result;
}

async function save(uid = A, overrides: Partial<typeof answers> = {}) {
  await as("authenticated", uid);
  return rpc<{ broker_id: string; status: string }>("public.broker_save_intake($1::jsonb)", [JSON.stringify({ ...answers, ...overrides })]);
}

async function own(uid = A) {
  await as("authenticated", uid);
  return rpc<Json | null>("public.broker_get_my_profile()");
}

async function activate(uid = A) {
  await as("authenticated", uid);
  return rpc("public.broker_activate_promo($1)", ["AGENT01"]);
}

async function verify(id: string, license = "TEST01", verified = true, source = SOURCE, note = NOTE, expectedUpdatedAt?: string) {
  await as("authenticated", ADMIN);
  const updatedAt = expectedUpdatedAt ?? (await db.query<{ updated_at: string }>("SELECT updated_at::text FROM public.broker_profiles WHERE id=$1", [id])).rows[0].updated_at;
  return rpc("public.admin_verify_broker_license($1,$2,$3,$4,$5,$6::timestamptz)", [id, license, source, note, verified, updatedAt]);
}

async function activatedBroker(uid = A) {
  const created = await save(uid);
  await activate(uid);
  await verify(created.broker_id);
  return created.broker_id;
}

async function receipts() {
  await db.exec("RESET ROLE");
  return (await db.query<{ receipt: Json }>("SELECT to_jsonb(r) AS receipt FROM public.promo_code_redemptions r ORDER BY created_at,id")).rows.map(r => r.receipt);
}

async function noCommercialWrites() {
  await db.exec("RESET ROLE");
  const rows = await db.query<{ contractors: number; checkouts: number; paid_ledger: number; subscriptions: number }>(`
    SELECT (SELECT count(*)::int FROM public.contractors) AS contractors,
      (SELECT count(*)::int FROM public.checkout_sessions) AS checkouts,
      (SELECT count(*)::int FROM public.contractor_activation_ledger) AS paid_ledger,
      (SELECT count(*)::int FROM public.contractor_subscriptions) AS subscriptions
  `);
  expect(rows.rows[0]).toEqual({ contractors: 0, checkouts: 0, paid_ledger: 0, subscriptions: 0 });
}

async function catalogSnapshot() {
  return (await db.query<{ catalog: Json }>(`
    SELECT jsonb_build_object(
      'columns', (SELECT jsonb_agg(to_jsonb(c) ORDER BY table_name,ordinal_position)
        FROM information_schema.columns c WHERE table_schema='public'),
      'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname)
        FROM pg_policies p WHERE schemaname='public'),
      'indexes', (SELECT jsonb_agg(to_jsonb(i) ORDER BY tablename,indexname)
        FROM pg_indexes i WHERE schemaname='public'),
      'triggers', (SELECT jsonb_agg(pg_get_triggerdef(t.oid) ORDER BY c.relname,t.tgname)
        FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
        JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal),
      'functions', (SELECT jsonb_agg(pg_get_functiondef(p.oid) ORDER BY p.proname,p.oid)
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'),
      'table_acl', (SELECT jsonb_agg(jsonb_build_object('table',c.relname,'grantee',a.grantee,
          'grantor',a.grantor,'privilege',a.privilege_type,'grantable',a.is_grantable)
          ORDER BY c.relname,a.grantee,a.privilege_type,a.grantor)
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE n.nspname='public')
    ) AS catalog
  `)).rows[0].catalog;
}

async function rollbackSnapshot() {
  const rows: Record<string, Json[]> = {};
  for (const table of ["profiles", "broker_profiles", "promo_codes", "promo_code_redemptions", "system_audit_logs"]) {
    rows[table] = (await db.query<{ row: Json }>(`SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY id`)).rows.map(r => r.row);
  }
  return { catalog: await catalogSnapshot(), rows };
}

async function expectRollbackRefused(reason: RegExp) {
  await db.exec("RESET ROLE");
  const before = await rollbackSnapshot();
  await expect(db.exec(rollback)).rejects.toThrow(reason);
  await db.exec("ROLLBACK");
  expect(await rollbackSnapshot()).toEqual(before);
}

async function legacyBroker() {
  await db.exec("RESET ROLE");
  return (await db.query<{ id: string }>(
    "INSERT INTO public.broker_profiles(profile_id,agency_name,license_number) VALUES ($1,'Agence synthétique antérieure','TEST01') RETURNING id", [A],
  )).rows[0].id;
}

beforeEach(async () => {
  db = new PGlite();
  await db.exec(readFileSync("src/test/broker-agent01-schema.sql", "utf8"));
  for (const uid of [A, B, OWNER, ADMIN]) {
    await db.query("INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ($1,$2,now())", [uid, `${uid}@example.test`]);
    await db.query("INSERT INTO public.profiles(user_id,full_name,email) VALUES ($1,'Compte synthétique',$2)", [uid, `${uid}@example.test`]);
    await db.query("INSERT INTO public.user_roles(user_id,role) VALUES ($1,$2)", [uid, uid === ADMIN ? "admin" : "homeowner"]);
  }
  await db.query("INSERT INTO public.properties(id,user_id,address,private_details) VALUES ($1,$2,'Adresse synthétique privée','{\"private\":true}')", [PROPERTY, OWNER]);
  baselineCatalog = await catalogSnapshot();
  await db.exec(migration);
}, 60_000);
afterEach(async () => { await db?.close(); });

describe("broker AGENT01 real PostgreSQL access and entitlement rules", { timeout: 60_000 }, () => {
  it("denies anonymous and session-less access to intake, promotion and reference choices", async () => {
    await as("anon");
    await expect(rpc("public.broker_save_intake($1::jsonb)", [JSON.stringify(answers)])).rejects.toThrow(/permission denied/);
    await expect(rpc("public.broker_activate_promo('AGENT01')")).rejects.toThrow(/permission denied/);
    await expect(rpc("public.search_reference_brokers('Exemple')")).rejects.toThrow(/permission denied/);
    await expect(rpc("public.get_my_reference_broker()")).rejects.toThrow(/permission denied/);
    await as("authenticated");
    await expect(rpc("public.broker_save_intake($1::jsonb)", [JSON.stringify(answers)])).rejects.toThrow(/auth_required/);
    await noCommercialWrites();
  });

  it("saves the raw answers once, resumes the same profile and excludes private fields from other users", async () => {
    const first = await save();
    const replay = await save(A, { goals: "Objectif révisé" });
    expect(replay).toEqual(first);
    const row = await own();
    expect(row).toMatchObject({ id: first.broker_id, professional_name: "Courtier Exemple", agency_name: "Agence Exemple", license_number: "TEST01", license_verification_status: "declared", promo_active: false });
    expect(row?.intake_answers).toEqual({ ...answers, goals: "Objectif révisé" });
    expect((await db.query("SELECT id FROM public.broker_profiles")).rows).toHaveLength(1);
    await as("authenticated", B);
    expect((await db.query("SELECT * FROM public.broker_profiles")).rows).toEqual([]);
    expect(await rpc("public.broker_get_my_profile()")).toBeNull();
    expect(await rpc("public.search_reference_brokers('Exemple')")).toEqual([]);
    await expect(rpc("public.admin_list_broker_verifications()")).rejects.toThrow(/admin_required/);
  });

  it("refuses direct ownership, verification, promotion and reference-consent forgery", async () => {
    const { broker_id } = await save();
    for (const assignment of [
      "license_verification_status='verified',license_verified_at=now()",
      "promo_activated_at=now(),promo_expires_at=now()+interval '100 years'",
      "promo_pending=true,promo_code='AGENT01'",
      `profile_id='${B}'`,
    ]) {
      await expect(db.query(`UPDATE public.broker_profiles SET ${assignment} WHERE id=$1`, [broker_id])).rejects.toThrow(/broker_privileged_fields/);
    }
    await as("authenticated", OWNER);
    await expect(db.query("UPDATE public.profiles SET reference_broker_id=$1,reference_broker_consented_at=now() WHERE user_id=$2", [broker_id, OWNER])).rejects.toThrow(/reference_broker_requires_consent_rpc/);
    await as("authenticated", ADMIN);
    await expect(db.query("UPDATE public.broker_profiles SET license_verification_status='verified',license_verified_at=now() WHERE id=$1", [broker_id])).rejects.toThrow(/broker_privileged_fields/);
  });

  it("records AGENT01 as pending until an admin verifies the exact licence with evidence", async () => {
    const { broker_id } = await save();
    expect(await activate()).toMatchObject({ status: "pending_verification", amount_cents: 0, auto_renew: false });
    expect(await own()).toMatchObject({ promo_pending: true, promo_active: false, promo_activated_at: null, promo_expires_at: null });
    expect(await receipts()).toEqual([]);
    await as("authenticated", A);
    await expect(rpc("public.admin_verify_broker_license($1,$2,$3,$4,true,now())", [broker_id, "TEST01", SOURCE, NOTE])).rejects.toThrow(/admin_required/);
    await expect(verify(broker_id, "OTHER01")).rejects.toThrow(/license_changed_refresh_required/);
    await expect(verify(broker_id, "TEST01", true, "https://registre.oaciq.com.evil.example/", NOTE)).rejects.toThrow(/verification_evidence_required/);
    await expect(verify(broker_id, "TEST01", true, SOURCE, "Trop court")).rejects.toThrow(/verification_evidence_required/);
    const verified = await verify(broker_id);
    expect(verified).toMatchObject({ status: "verified", promotion: { status: "activated", amount_cents: 0, auto_renew: false } });
    expect(await own()).toMatchObject({ promo_pending: false, promo_active: true, license_verified_number: "TEST01", promo_license_key: "TEST01" });
    expect((await db.query<{ yearly: boolean }>("SELECT promo_expires_at=promo_activated_at+interval '12 months' AS yearly FROM public.broker_profiles WHERE id=$1", [broker_id])).rows[0].yearly).toBe(true);
    await noCommercialWrites();
  });

  it("replays activation and profile saves without extending the original twelve months", async () => {
    await activatedBroker();
    const before = await own();
    const receiptBefore = await receipts();
    expect(await activate()).toMatchObject({ status: "already_activated", amount_cents: 0, auto_renew: false });
    await save(A, { goals: "Nouveau texte déclaré" });
    const after = await own();
    expect(after?.promo_activated_at).toEqual(before?.promo_activated_at);
    expect(after?.promo_expires_at).toEqual(before?.promo_expires_at);
    expect(after?.license_verified_at).toEqual(before?.license_verified_at);
    expect(after?.promo_active).toBe(true);
    expect(await receipts()).toEqual(receiptBefore);
    await noCommercialWrites();
  });

  it("blocks a second account from claiming the same normalized licence", async () => {
    await activatedBroker();
    const other = await save(B, { identity: "Autre Courtier, Autre Agence", license: "test-01" });
    await expect(activate(B)).rejects.toThrow(/promotion_already_used/);
    await expect(verify(other.broker_id)).rejects.toThrow(/broker_verified_license_once|duplicate key/);
    expect(await own(B)).toMatchObject({ promo_active: false, promo_activated_at: null, promo_expires_at: null });
    expect(await receipts()).toHaveLength(1);
    await noCommercialWrites();
  });

  it("keeps the immutable receipt after profile deletion and prevents a replacement profile from regranting", async () => {
    const id = await activatedBroker();
    const original = (await receipts())[0];
    await as("authenticated", A);
    await db.query("DELETE FROM public.broker_profiles WHERE id=$1", [id]);
    const remaining = await receipts();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]).toMatchObject({ broker_profile_id: null, broker_license_key: "TEST01", user_id: A, redeemed_at: original.redeemed_at });
    const replacement = await save();
    expect(replacement.broker_id).not.toBe(id);
    await expect(activate()).rejects.toThrow(/promotion_already_used/);
    expect(await own()).toMatchObject({ promo_active: false, promo_activated_at: null, promo_expires_at: null });
    await as("service_role");
    await expect(db.query("DELETE FROM public.promo_code_redemptions")).rejects.toThrow(/broker_promo_receipt_is_permanent/);
    await expect(db.query("UPDATE public.promo_code_redemptions SET broker_license_key='OTHER01'")).rejects.toThrow(/broker_promo_receipt_is_immutable/);
    await noCommercialWrites();
  });

  it("invalidates verification when the declared licence changes and never renews the grant", async () => {
    const id = await activatedBroker();
    const before = await own();
    await save(A, { license: "TEST03" });
    expect(await own()).toMatchObject({ license_number: "TEST03", license_verification_status: "declared", license_verified_at: null, promo_active: false, promo_activated_at: before?.promo_activated_at, promo_expires_at: before?.promo_expires_at });
    await verify(id, "TEST03");
    expect((await own())?.promo_active).toBe(false);
    await expect(activate()).rejects.toThrow(/promotion_already_used/);
    expect(await receipts()).toHaveLength(1);
    await noCommercialWrites();
  });

  it("requires explicit owner consent and keeps reference selection separate from property access", async () => {
    const { broker_id } = await save();
    await as("authenticated", OWNER);
    await expect(rpc("public.set_my_reference_broker($1,true)", [broker_id])).rejects.toThrow(/broker_not_verified/);
    await verify(broker_id);
    await as("authenticated", OWNER);
    await expect(rpc("public.set_my_reference_broker($1,false)", [broker_id])).rejects.toThrow(/explicit_consent_required/);
    const found = await rpc<Json[]>("public.search_reference_brokers('Exemple')");
    expect(found).toHaveLength(1);
    expect(Object.keys(found[0]).sort()).toEqual(["agency_name", "city", "id", "license_number", "license_verified_at", "professional_name"].sort());
    const selected = await rpc<Json>("public.set_my_reference_broker($1,true)", [broker_id]);
    expect(selected).toMatchObject({ broker: { id: broker_id }, eligible: true });
    expect(selected.consented_at).toEqual(expect.any(String));
    await as("authenticated", A);
    expect((await db.query("SELECT * FROM public.profiles WHERE user_id=$1", [OWNER])).rows).toEqual([]);
    expect((await db.query("SELECT * FROM public.properties WHERE id=$1", [PROPERTY])).rows).toEqual([]);
    expect(await rpc("public.get_my_reference_broker()")).toEqual({ broker: null, consented_at: null, eligible: false });
    await verify(broker_id, "TEST01", false);
    await as("authenticated", OWNER);
    expect(await rpc("public.get_my_reference_broker()")).toMatchObject({ broker: { id: broker_id }, eligible: false });
    expect(await rpc("public.search_reference_brokers('Exemple')")).toEqual([]);
    expect(await rpc("public.set_my_reference_broker(null,false)")).toEqual({ broker: null, consented_at: null, eligible: false });
    await noCommercialWrites();
  });

  it("does not allow the dedicated broker code to create a contractor or checkout redemption", async () => {
    await as("service_role");
    await expect(db.query("INSERT INTO public.promo_code_redemptions(promo_code_id,user_id,status) SELECT id,$1,'reserved' FROM public.promo_codes WHERE code='AGENT01'", [A])).rejects.toThrow(/broker_promo_requires_verified_license/);
    expect(await receipts()).toEqual([]);
    await noCommercialWrites();
  });

  it("accepts natural spoken numbers while keeping the original answers and rejecting invalid ranges", async () => {
    await save(A, { yearsExperience: "10 ans", annualTransactions: "environ 20" });
    expect(await own()).toMatchObject({ years_experience: 10, annual_transactions: 20, intake_answers: { yearsExperience: "10 ans", annualTransactions: "environ 20" } });
    await save(A, { yearsExperience: "zéro", annualTransactions: "aucune" });
    expect(await own()).toMatchObject({ years_experience: 0, annual_transactions: 0 });
    await expect(save(A, { yearsExperience: "-1" })).rejects.toThrow(/invalid_broker_numbers/);
    await expect(save(A, { annualTransactions: "5001" })).rejects.toThrow(/invalid_broker_numbers/);
  });

  it("preserves valid admin verification and its audit when the pending promotion is unavailable", async () => {
    const { broker_id } = await save();
    await activate();
    await db.exec("RESET ROLE; UPDATE public.promo_codes SET active=false WHERE code='AGENT01'");
    expect(await verify(broker_id)).toMatchObject({ status: "verified", promotion: { status: "unavailable", active: false } });
    expect(await own()).toMatchObject({ license_verification_status: "verified", promo_active: false, promo_activated_at: null, promo_expires_at: null });
    expect(await receipts()).toEqual([]);
    expect((await db.query<{ count: number }>("SELECT count(*)::int AS count FROM public.system_audit_logs WHERE action='broker_license_verified'")).rows[0].count).toBe(1);
    await noCommercialWrites();
  });

  it("does not report a revoked licence as an active replayed promotion", async () => {
    const id = await activatedBroker();
    const before = await own();
    await verify(id, "TEST01", false);
    expect(await activate()).toMatchObject({ status: "already_activated", active: false });
    expect(await own()).toMatchObject({ license_verification_status: "revoked", promo_active: false, promo_activated_at: before?.promo_activated_at, promo_expires_at: before?.promo_expires_at });
    expect(await receipts()).toHaveLength(1);
  });

  it("invalidates changed identity and refuses an admin decision based on the stale profile", async () => {
    const id = await activatedBroker();
    await as("authenticated", ADMIN);
    const stale = (await db.query<{ updated_at: string }>("SELECT updated_at::text FROM public.broker_profiles WHERE id=$1", [id])).rows[0].updated_at;
    await save(A, { identity: "Nouveau Nom, Nouvelle Agence" });
    expect(await own()).toMatchObject({ license_number: "TEST01", license_verification_status: "declared", license_verified_at: null, promo_active: false });
    await expect(verify(id, "TEST01", true, SOURCE, NOTE, stale)).rejects.toThrow(/broker_changed_refresh_required/);
    await verify(id);
    expect(await own()).toMatchObject({ license_verification_status: "verified", promo_active: true });
    expect(await receipts()).toHaveLength(1);
  });
});

describe("broker AGENT01 strict rollback before use", { timeout: 60_000 }, () => {
  it("restores the original schema, policy and exact ACLs while preserving pre-existing rows", async () => {
    const id = await legacyBroker();
    await db.exec("INSERT INTO public.promo_codes(code,label) VALUES ('UNRELATED_TEST','Offre synthétique antérieure'); INSERT INTO public.system_audit_logs(action,entity_type,source) VALUES ('unrelated_test','fixture','fixture')");
    const before = await rollbackSnapshot();
    await db.exec(rollback);
    expect(await catalogSnapshot()).toEqual(baselineCatalog);
    expect(await rpc("to_regnamespace('private')")).toBeNull();
    const after = await rollbackSnapshot();
    expect(after.rows.promo_codes).toEqual(before.rows.promo_codes.filter(row => row.code !== "AGENT01"));
    expect(after.rows.system_audit_logs).toEqual(before.rows.system_audit_logs);
    await as("authenticated", B);
    const broker = (await db.query<Json>("SELECT * FROM public.broker_profiles WHERE id=$1", [id])).rows[0];
    expect(broker).toMatchObject({ id, profile_id: A, agency_name: "Agence synthétique antérieure", license_number: "TEST01" });
    expect(broker).not.toHaveProperty("intake_answers");
    await noCommercialWrites();
  });

  it("preserves unrelated objects in private without a schema cascade", async () => {
    await db.exec("CREATE TABLE private.unrelated_fixture(value text); INSERT INTO private.unrelated_fixture VALUES ('synthetic'); CREATE FUNCTION private.unrelated_fixture_fn() RETURNS integer LANGUAGE sql AS 'SELECT 7'");
    await db.exec(rollback);
    expect(await rpc("private.unrelated_fixture_fn()")).toBe(7);
    expect((await db.query("SELECT * FROM private.unrelated_fixture")).rows).toEqual([{ value: "synthetic" }]);
    expect(await rpc("to_regprocedure('public.broker_save_intake(jsonb)')")).toBeNull();
    expect(await rpc("to_regprocedure('private.activate_broker_promo(uuid,text)')")).toBeNull();
  });

  it("refuses rollback after saved intake and preserves every saved answer", async () => {
    await save();
    await expectRollbackRefused(/rollback_refused_intake/);
  });

  it("refuses a populated new field even when the raw intake object is empty", async () => {
    const id = await legacyBroker();
    await db.query("UPDATE public.broker_profiles SET professional_name='Nom synthétique' WHERE id=$1", [id]);
    await expectRollbackRefused(/rollback_refused_intake/);
  });

  it("refuses a pending promotion before any entitlement or receipt exists", async () => {
    await legacyBroker();
    await activate();
    expect(await receipts()).toEqual([]);
    await expectRollbackRefused(/rollback_refused_broker_history/);
  });

  it("refuses verification history, including its audit after the broker row is deleted", async () => {
    const id = await legacyBroker();
    await verify(id);
    await expectRollbackRefused(/rollback_refused_broker_history/);
    await as("authenticated", A);
    await db.query("DELETE FROM public.broker_profiles WHERE id=$1", [id]);
    await expectRollbackRefused(/rollback_refused_audit_history/);
  });

  it("preserves revoked reference-consent history even after the current choice is empty", async () => {
    await as("authenticated", OWNER);
    await rpc("public.set_my_reference_broker(null,false)");
    await expectRollbackRefused(/rollback_refused_consent_history/);
    await db.exec("UPDATE public.profiles SET reference_broker_revoked_at=NULL");
    await expectRollbackRefused(/rollback_refused_audit_history/);
  });

  it("refuses an immutable receipt after its broker reference has become null", async () => {
    const id = await activatedBroker();
    await as("authenticated", A);
    await db.query("DELETE FROM public.broker_profiles WHERE id=$1", [id]);
    expect((await receipts())[0]).toMatchObject({ broker_profile_id: null, broker_license_key: "TEST01" });
    await expectRollbackRefused(/rollback_refused_receipt/);
  });

  it("refuses a seed with usage even if no redemption row is present", async () => {
    await db.exec("UPDATE public.promo_codes SET current_redemptions_count=1 WHERE code='AGENT01'");
    await expectRollbackRefused(/rollback_refused_seed_changed_or_used/);
  });

  it("refuses a seed referenced outside redemptions instead of erasing an ON DELETE SET NULL reference", async () => {
    await db.exec("CREATE TABLE public.unrelated_promo_fixture(id integer PRIMARY KEY,promo_code_id uuid REFERENCES public.promo_codes(id) ON DELETE SET NULL); INSERT INTO public.unrelated_promo_fixture SELECT 1,id FROM public.promo_codes WHERE code='AGENT01'");
    const before = (await db.query("SELECT * FROM public.unrelated_promo_fixture")).rows;
    await expectRollbackRefused(/rollback_refused_promo_reference/);
    expect((await db.query("SELECT * FROM public.unrelated_promo_fixture")).rows).toEqual(before);
  });

  it("rolls back all preceding removal when an unexpected view depends on an added column", async () => {
    await db.exec("CREATE VIEW public.unrelated_broker_fixture AS SELECT professional_name FROM public.broker_profiles");
    await expectRollbackRefused(/cannot drop.*because other objects depend on it/);
    expect(await rpc("to_regclass('public.unrelated_broker_fixture')")).not.toBeNull();
  });
});
