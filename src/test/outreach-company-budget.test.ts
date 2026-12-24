// @vitest-environment node
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { prepareColdOutreachSms } from "../../supabase/functions/_shared/smsEncoding";
import { previewSms } from "../../supabase/functions/_shared/outreachExperiment";

const schema = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE outreach_settings(id boolean primary key,email_daily_limit int,sms_daily_limit int);
INSERT INTO outreach_settings VALUES(true,25,25);
CREATE TABLE contractor_prospects(id uuid primary key,source_record_id text,normalized_domain text,email text,phone text,phone_e164 text,category_slug text,trade text,do_not_contact boolean,suppression_reason text);
CREATE TABLE contractor_leads(id uuid primary key,source_prospect_id uuid,metadata_json jsonb,email text,phone text,phone_e164 text,contractor_id uuid,do_not_contact boolean,unsubscribed_at timestamptz,last_sms_at timestamptz,last_email_at timestamptz,last_contacted_at timestamptz,personal_sms_sent_at timestamptz);
CREATE TABLE contractors(id uuid,user_id uuid,email text);
CREATE TABLE outreach_email_claims(idempotency_key text primary key,recipient_email text,campaign text,status text default 'sending',attempts int default 1,created_at timestamptz default now(),updated_at timestamptz default now());
CREATE TABLE outreach_daily_sms_reservations(id uuid default gen_random_uuid(),day_local date,dedupe_key text,prospect_id uuid,lane text,created_at timestamptz default now());
CREATE TABLE ab_test_assignments(test_key text,bucket text,visitor_id text,path text);
CREATE TABLE sms_events_v2(twilio_sid text,status text,normalized_phone text,created_at timestamptz);
CREATE TABLE outreach_replies(lead_id uuid,intent text,metadata jsonb);
CREATE TABLE pipeline_engagement_events(id uuid default gen_random_uuid(),lead_id uuid,prospect_id uuid,contractor_id uuid,user_id uuid,metadata jsonb,event_type text,idempotency_key text unique);
CREATE TABLE contractor_activation_ledger(id uuid default gen_random_uuid(),contractor_id uuid,action text,source text,metadata jsonb);
CREATE FUNCTION record_engagement_event(_event_type text,_channel text,_status text,_provider text,_contractor_id uuid,_source_table text,_source_row_id text,_metadata jsonb,_idempotency_key text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE id uuid; BEGIN INSERT INTO pipeline_engagement_events(event_type,contractor_id,metadata,idempotency_key) VALUES(_event_type,_contractor_id,_metadata,_idempotency_key) ON CONFLICT DO NOTHING RETURNING pipeline_engagement_events.id INTO id; RETURN id; END $$;
`;
const migration = readFileSync("drizzle/migrations/0064_outreach_unique_company_budget_100.sql", "utf8");
const historyMigration = readFileSync("drizzle/migrations/0065_outreach_preserve_company_history.sql", "utf8");
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let db: PGlite;
async function seed(n: number, domain = `company${n}.test`) {
  await db.query(`INSERT INTO contractor_prospects(id,normalized_domain,email,phone,category_slug) VALUES($1,$2,$3,$4,'ventilation')`, [id(n),domain,`contact${n}@example.test`,`+1555${String(n).padStart(7,"0")}`]);
  await db.query(`INSERT INTO contractor_leads(id,source_prospect_id,email,contractor_id) VALUES($1,$1,$2,$1)`, [id(n),`contact${n}@example.test`]);
}
async function email(n: number) {
  const r = await db.query<{result: string}>("SELECT claim_outreach_email($1,$2,'entry350-hiver-2026') AS result", [`key${n}`,`contact${n}@example.test`]);
  return r.rows[0].result;
}
async function sms(n: number, lane="paid") {
  const r = await db.query<{result: {granted:boolean;reason?:string}}>("SELECT reserve_outreach_sms_slot($1,$2,$3) AS result", [`+1555${String(n).padStart(7,"0")}`,id(n),lane]);
  return r.rows[0].result;
}
describe("existing shared reservations: 100 new companies, not 100/channel", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(schema);
    await db.exec(migration.slice(migration.indexOf("ALTER TABLE")));
    await db.exec(historyMigration.slice(historyMigration.indexOf("CREATE OR REPLACE FUNCTION")));
    for(let n=1;n<=103;n++) await seed(n);
  }, 30000);
  afterAll(async () => { await db.close(); });
  it("accepts 52 email + 48 SMS and rejects the 101st on either channel", async () => {
    for(let n=1;n<=52;n++) expect(await email(n)).toBe("claimed");
    for(let n=53;n<=100;n++) expect((await sms(n)).granted).toBe(true);
    expect(await email(101)).toBe("daily_new_company_cap_reached");
    expect(await sms(102)).toMatchObject({granted:false,reason:"daily_new_company_cap_reached"});
    const b=await db.query<{budget:{cap:number;used:number;remaining:number;provider_limits_verified:boolean}}>("SELECT outreach_budget_snapshot() AS budget");
    expect(b.rows[0].budget).toMatchObject({cap:100,used:100,remaining:0,provider_limits_verified:false});
  });
  it("blocks another channel for an already reserved company", async () => {
    expect(await sms(1)).toMatchObject({granted:false,reason:"company_already_contacted"});
    expect(await email(53)).toBe("company_already_contacted");
  });
  it("keeps idempotent retries in their original new-company slot", async () => {
    expect(await email(1)).toBe("duplicate_in_flight");
    await db.exec("UPDATE outreach_email_claims SET status='failed_retryable',updated_at=now()-interval '31 minutes' WHERE idempotency_key='key1'");
    expect(await email(1)).toBe("claimed_retry");
    const r=await db.query<{used:number}>("SELECT (outreach_budget_snapshot()->>'used')::int AS used");
    expect(r.rows[0].used).toBe(100);
  });
  it("counts same-channel followups separately, never invents followup history", async () => {
    await db.exec("UPDATE outreach_daily_sms_reservations SET day_local=day_local-1 WHERE prospect_id='"+id(53)+"'");
    expect((await sms(53,"followup")).granted).toBe(true);
    expect(await sms(103,"followup")).toMatchObject({granted:false,reason:"followup_without_channel_history"});
    const r=await db.query<{f:number}>("SELECT (outreach_budget_snapshot()->>'followups')::int AS f");
    expect(r.rows[0].f).toBe(1);
  });
  it("keeps email followups separate with the existing seven-day recipient cooldown", async () => {
    await db.exec("UPDATE outreach_email_claims SET status='sent' WHERE idempotency_key='key3'");
    const recent=await db.query<{r:string}>("SELECT claim_outreach_email('followup3','contact3@example.test','entry350-hiver-2026') AS r");
    expect(recent.rows[0].r).toBe("recipient_cooldown");
    await db.exec("UPDATE outreach_email_claims SET created_at=now()-interval '8 days' WHERE idempotency_key='key3'");
    const later=await db.query<{r:string}>("SELECT claim_outreach_email('followup3','contact3@example.test','entry350-hiver-2026') AS r");
    expect(later.rows[0].r).toBe("claimed");
    const kind=await db.query<{contact_kind:string}>("SELECT contact_kind FROM outreach_email_claims WHERE idempotency_key='followup3'");
    expect(kind.rows[0].contact_kind).toBe("followup");
  });
  it("deduplicates CRM siblings by canonical company, not address or record", async () => {
    await seed(104,"company1.test");
    expect(await email(104)).toBe("company_already_contacted");
    const r=await db.query<{r:string}>("SELECT claim_outreach_email('unknown','unlinked@example.test','entry350-hiver-2026') AS r");
    expect(r.rows[0].r).toBe("company_identity_unresolved");
  });
  it("preserves company opt-outs and contacts predating the reservation ledger", async () => {
    await seed(105); await seed(106);
    await db.query("UPDATE contractor_prospects SET do_not_contact=true WHERE id=$1",[id(105)]);
    expect(await email(105)).toBe("company_suppressed");
    await db.query("UPDATE contractor_leads SET last_sms_at=now()-interval '10 days' WHERE id=$1",[id(106)]);
    expect(await email(106)).toBe("company_history_blocked");
    expect(await sms(106)).toMatchObject({granted:false,reason:"company_history_blocked"});
  });
  it("does not give anonymous or browser users access to the shared budget helper", async () => {
    const r=await db.query<{anon:boolean;authenticated:boolean;service:boolean}>("SELECT has_function_privilege('anon','outreach_budget_snapshot()','EXECUTE') AS anon,has_function_privilege('authenticated','outreach_budget_snapshot()','EXECUTE') AS authenticated,has_function_privilege('service_role','outreach_budget_snapshot()','EXECUTE') AS service");
    expect(r.rows[0]).toEqual({anon:false,authenticated:false,service:true});
  });
  it("assigns stable 50/50 buckets within each channel and trade", async () => {
    const r=await db.query<{a:number;b:number}>(`SELECT count(*) FILTER(WHERE v='A')::int AS a,count(*) FILTER(WHERE v='B')::int AS b FROM (SELECT outreach_ab_bucket('domain:synthetic'||i,'email','ventilation') AS v FROM generate_series(1,10000) i) s`);
    expect(r.rows[0].a).toBeGreaterThan(4800); expect(r.rows[0].a).toBeLessThan(5200);
    expect(r.rows[0].a+r.rows[0].b).toBe(10000);
    const assignment=await db.query<{bucket:string}>("SELECT bucket FROM ab_test_assignments WHERE visitor_id=md5('domain:company1.test')");
    const persisted=await db.query<{ab_variant:string}>("SELECT ab_variant FROM outreach_email_claims WHERE idempotency_key='key1'");
    expect(assignment.rows).toHaveLength(1);
    expect(assignment.rows[0].bucket).toBe(persisted.rows[0].ab_variant);
  });
  it("does not count TEST/manual activations; records one real signed LIVE ledger conversion", async () => {
    await db.exec("UPDATE outreach_email_claims SET status='sent' WHERE idempotency_key='key2'");
    for(const [source,live] of [["stripe_webhook",false],["admin",true],["stripe_webhook",true],["stripe_webhook",true]]) {
      await db.query("INSERT INTO contractor_activation_ledger(contractor_id,action,source,metadata) VALUES($1,'entry_activation_350_paid',$2,$3)",[id(2),source,{livemode:live,stripe_session_id:"synthetic-session"}]);
    }
    const r=await db.query<{n:number}>("SELECT count(*)::int AS n FROM pipeline_engagement_events WHERE event_type='outreach_activation_paid_live'");
    expect(r.rows[0].n).toBe(1);
  });
  it("attaches authoritative variant and channel to real replies and registration events", async () => {
    await db.query("INSERT INTO outreach_replies(lead_id,intent,metadata) VALUES($1,'positive',$2)",[id(2),{outreach_variant:"forged"}]);
    await db.query("INSERT INTO pipeline_engagement_events(lead_id,event_type,metadata) VALUES($1,'onboarding_started','{}')",[id(2)]);
    const expected=await db.query<{ab_variant:string}>("SELECT ab_variant FROM outreach_email_claims WHERE idempotency_key='key2'");
    const replies=await db.query<{metadata:{outreach_variant:string;outreach_channel:string}}>("SELECT metadata FROM outreach_replies WHERE intent='positive'");
    const signups=await db.query<{metadata:{outreach_variant:string;outreach_channel:string}}>("SELECT metadata FROM pipeline_engagement_events WHERE event_type='onboarding_started'");
    expect(replies.rows[0].metadata).toMatchObject({outreach_variant:expected.rows[0].ab_variant,outreach_channel:"email"});
    expect(signups.rows[0].metadata).toMatchObject({outreach_variant:expected.rows[0].ab_variant,outreach_channel:"email"});
  });
  it("retains the existing one-segment guard for both exact SMS variants", () => {
    for(const v of ["A","B"] as const) expect(prepareColdOutreachSms(previewSms(v)).ok).toBe(false);
  });
});