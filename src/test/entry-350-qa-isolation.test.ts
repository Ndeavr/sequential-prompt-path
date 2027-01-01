// @vitest-environment node
import { describe,it,expect,beforeEach,afterEach } from 'vitest';
import { createQa,OWNER,OTHER } from './support/entry350Qa';
let qa:Awaited<ReturnType<typeof createQa>>;
const Q='00000000-0000-4000-8000-000000000010';
beforeEach(async()=>{qa=await createQa();await qa.db.query(`insert into contractor_pricing_quotes(id,user_id,company_name,city,trade_primary,input_payload) values($1,$2,'Atelier local','Laval','Cuisine','{}')`,[Q,OWNER]);},15000);
afterEach(async()=>{await qa.close();});
async function plan(token=qa.ownerToken,target=OWNER){const r=await qa.queryAs(token,'select contractor_plan_code($1) plan',[target]);return r.rows[0].plan;}
async function create(kind:'personal'|'invited'){
  const result=kind==='personal'?await qa.checkout(kind,{entryActivation:true,quoteId:Q,ref:'LOCAL-QA',successUrl:'http://localhost:8080/entrepreneur/plan-personnalise/'+Q+'?ref=LOCAL-QA&session_id={CHECKOUT_SESSION_ID}',cancelUrl:'http://localhost:8080/entrepreneur/plan-personnalise/'+Q+'?ref=LOCAL-QA&checkout=canceled'},qa.ownerToken):await qa.checkout(kind,{activation_token:qa.invite({email:'owner-two@qa.invalid'}).token,email:'owner-two@qa.invalid',test_mode:true});
  expect(result.status).toBe(200);return qa.sessions[qa.sessions.length-1];
}
describe('isolated SQL/session safety',()=>{
  it('a paid appointment plan (Stripe subscription) already includes the profile: no 350 session; a plan row without Stripe subscription does not block', async()=>{
    const first=await create('personal');
    const c=(await qa.db.query<{id:string}>('select id from contractors where user_id=$1',[OWNER])).rows[0];
    expect(c?.id).toBeTruthy();
    await qa.db.query(`insert into contractor_subscriptions(contractor_id,plan_id,status,payment_status) values($1,'croissance','active','paid')`,[c.id]);
    expect((await create('personal')).id).toBe(first.id);
    await qa.db.query(`update contractor_subscriptions set stripe_subscription_id='sub_local_fixture' where contractor_id=$1`,[c.id]);
    const blocked=await qa.checkout('personal',{entryActivation:true,quoteId:Q,ref:'LOCAL-QA'},qa.ownerToken);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({code:'already_active',annual_presence_reason:'bundled_with_plan'});
    expect(qa.sessions).toHaveLength(1);
  });
  it('identical entry350 retries reuse one Stripe session before any payment', async()=>{
    const first=await create('personal');
    const retry=await create('personal');
    expect(retry.id).toBe(first.id);
    expect(qa.sessions).toHaveLength(1);
    expect(qa.configs).toHaveLength(1);
    expect(await plan()).toBeNull();
    expect((await qa.db.query('select * from contractor_activation_ledger')).rows).toHaveLength(0);
  });
  it('two signed synthetic sessions, invalid token/anon denied and owner quote RLS enforced',async()=>{
    expect((await qa.queryAs(qa.ownerToken,'select * from contractor_pricing_quotes')).rows).toHaveLength(1);
    expect((await qa.queryAs(qa.otherToken,'select * from contractor_pricing_quotes')).rows).toHaveLength(0);
    await expect(qa.queryAs(null,'select contractor_plan_code($1)',[OWNER])).rejects.toThrow(/permission denied/);
    await expect(qa.queryAs(qa.ownerToken,'insert into user_roles values($1,\'admin\')',[OWNER])).rejects.toThrow();
    expect((await qa.checkout('personal',{entryActivation:true,quoteId:Q},qa.otherToken)).status).toBe(403);
    expect((await qa.checkout('personal',{entryActivation:true,quoteId:Q})).status).toBe(401);
    expect((await qa.checkout('personal',{entryActivation:true,quoteId:Q},qa.ownerToken+'bad')).status).toBe(401);
  });
  it('does not release an invited payment URL when the checkout receipt write fails',async()=>{
    qa.failNext('billing_checkout_sessions');
    const r=await qa.checkout('invited',{activation_token:qa.invite({email:'qa-owner@qa.invalid'}).token,email:'qa-owner@qa.invalid',test_mode:true});
    expect(r.status).toBe(503);
    // Stripe confirmed the expiry: reservation released, the message may say no payment is open.
    expect(r.body).toEqual({error:'checkout_record_unavailable',stage:'persist',code:'checkout_reservation_unavailable'});
    expect(qa.sessions[0].status).toBe('expired');
    expect(r.body.url).toBeUndefined();
    // Stripe creates a synthetic OPEN session, but no payable URL is returned
    // and no falsely completed funnel receipt is recorded.
    expect(qa.sessions).toHaveLength(1);
    expect(qa.peripheral.get('billing_checkout_sessions') ?? []).toHaveLength(0);
    expect(qa.peripheral.get('prospect_page_events') ?? []).toHaveLength(0);
    expect((await qa.db.query('select * from contractor_activation_ledger')).rows).toHaveLength(0);
  });
  it('returns the invited URL only after a linked checkout receipt persists',async()=>{
    const r=await qa.checkout('invited',{activation_token:qa.invite({email:'qa-owner@qa.invalid'}).token,email:'qa-owner@qa.invalid',test_mode:true});
    expect(r.status).toBe(200);
    expect(r.body.url).toBe(qa.sessions[0].url);
    const receipts=qa.peripheral.get('billing_checkout_sessions') ?? [];
    expect(receipts).toHaveLength(1);
    expect(receipts[0].stripe_checkout_session_id).toBe(qa.sessions[0].id);
    expect(receipts[0].checkout_status).toBe('open');
    expect(receipts[0].payment_status).toBe('unpaid');
  });
  it('signed webhook returns 503 before entitlements when canonical audit insert fails, then safely retries',async()=>{
    const s=await create('personal');
    qa.failNext('stripe_webhook_events');
    const denied=await qa.deliver(s);
    expect(denied.status).toBe(503);
    expect(denied.body.error).toBe('webhook_audit_unavailable');
    expect((await qa.db.query('select * from contractor_activation_ledger')).rows).toHaveLength(0);
    expect(await plan()).toBeNull();
    expect((await qa.deliver(s)).status).toBe(200);
    expect(await plan()).toBe('presence');
  });
  it('HMAC missing/bad and TEST signature on fake LIVE rejected before receipt writes',async()=>{
    const s=await create('personal');
    for(const signature of ['missing','bad','test'] as const)expect((await qa.deliver(s,{signature})).status).toBe(400);
    expect((await qa.db.query('select * from stripe_webhook_events')).rows).toHaveLength(0);
    expect(await plan()).toBeNull();
  });
});
describe.each(['personal','invited'] as const)('%s terminal Stripe audit retry — isolated signed webhook',kind=>{
  it('returns 500 on the final audit write and replays one original 350 receipt',async()=>{
    const s=await create(kind);
    const receiptId='evt_local_0';
    qa.failTerminalAuditOnce();
    const failed=await qa.deliver(s);
    expect(failed.status).toBe(500);
    expect(failed.body.error).toBe('webhook_audit_finalization_failed');
    const firstAudit=(await qa.db.query<any>(
      'select processing_status, success from stripe_webhook_events where stripe_event_id=$1',[receiptId],
    )).rows[0];
    expect(firstAudit.processing_status).not.toBe('processed');
    expect(firstAudit.success).not.toBe(true);
    const first=(await qa.db.query<any>(
      "select contractor_id, created_at, metadata from contractor_activation_ledger where action='entry_activation_350_paid'",
    )).rows;
    expect(first).toHaveLength(1);

    const replay=await qa.deliver(s);
    expect(replay.status).toBe(200);
    const finalAudit=(await qa.db.query<any>(
      'select processing_status, success from stripe_webhook_events where stripe_event_id=$1',[receiptId],
    )).rows[0];
    expect(finalAudit).toMatchObject({processing_status:'processed',success:true});
    const after=(await qa.db.query<any>(
      "select contractor_id, created_at, metadata from contractor_activation_ledger where action='entry_activation_350_paid'",
    )).rows;
    expect(after).toEqual(first);
    expect((await qa.deliver(s)).body.duplicate).toBe(true);
  });
});
describe.each(['personal','invited'] as const)('%s actual creation → signed handler → real SQL RLS/resolver',kind=>{
  it('paid receipt grants only presence, duplicate does not extend, refund+dispute revoke',async()=>{
    const s=await create(kind);const target=kind==='personal'?OWNER:OTHER;const token=kind==='personal'?qa.ownerToken:qa.otherToken;
    expect(s.mode).toBe('payment');expect(s.currency).toBe('cad');expect(s.amount_subtotal).toBe(35000);
    expect(s.amount_total).toBe(40241);
    expect(qa.configs[0].discounts).toBeUndefined();
    expect((await qa.deliver(s)).status).toBe(200);
    expect(await plan(token,target)).toBe('presence');
    const receipt=await qa.db.query<any>("select * from contractor_activation_ledger where action='entry_activation_350_paid'");
    expect(receipt.rows).toHaveLength(1);
    expect((await qa.deliver(s)).body.duplicate).toBe(true);
    const again=await qa.db.query<any>("select * from contractor_activation_ledger where action='entry_activation_350_paid'");
    expect(again.rows[0].created_at).toEqual(receipt.rows[0].created_at);
    expect((await qa.queryAs(kind==='personal'?qa.otherToken:qa.ownerToken,'select contractor_plan_code($1) plan',[target])).rows[0].plan).toBeNull();
    expect((await qa.queryAs(token,'select * from contractor_activation_ledger')).rows).toHaveLength(0);
    expect((await qa.deliver(s,{eventId:'evt_refund',type:'charge.refunded',object:{id:'ch_local',payment_intent:s.payment_intent,refunded:true}})).status).toBe(200);
    expect(await plan(token,target)).toBeNull();
    expect((await qa.deliver(s,{eventId:'evt_dispute',type:'charge.dispute.created',object:{id:'dp_local',payment_intent:s.payment_intent}})).status).toBe(200);
    expect((await qa.db.query("select * from contractor_activation_ledger where action='deactivated'")).rows).toHaveLength(1);
  });
  it('TEST signed paid fixture never grants production presence',async()=>{
    const s=await create(kind);expect((await qa.deliver(s,{live:false,signature:'test'})).status).toBe(200);
    expect(await plan(kind==='personal'?qa.ownerToken:qa.otherToken,kind==='personal'?OWNER:OTHER)).toBeNull();
  });
  it('rejects free/unpaid and invalid amount/mode/currency before activation',async()=>{
    const s=await create(kind);
    const variants=[{payment_status:'no_payment_required',amount_total:0},{payment_status:'unpaid'},{amount_total:0},{amount_subtotal:100},{currency:'usd'},{mode:'subscription'}];
    for(const [i,v] of variants.entries()){
      const r=await qa.deliver(s,{eventId:`evt_invalid_${i}`,object:{...s,status:'complete',payment_status:'paid',...v}});
      expect(r.body.ignored).toMatch(/^ignored_/);
    }
    expect((await qa.db.query("select * from contractor_activation_ledger where action='entry_activation_350_paid'")).rows).toHaveLength(0);
    expect(await plan()).toBeNull();
  });
  it('async success, 12-month earliest expiry and subscription priority',async()=>{
    const s=await create(kind);const target=kind==='personal'?OWNER:OTHER;const token=kind==='personal'?qa.ownerToken:qa.otherToken;
    expect((await qa.deliver(s,{type:'checkout.session.async_payment_succeeded'})).status).toBe(200);
    expect(await plan(token,target)).toBe('presence');
    await qa.db.exec("update contractor_activation_ledger set created_at=now()-interval '12 months'-interval '1 second' where action='entry_activation_350_paid'");
    expect(await plan(token,target)).toBeNull();
    const c=(await qa.db.query<any>('select id from contractors where user_id=$1',[target])).rows[0].id;
    await qa.db.query("insert into contractor_subscriptions(contractor_id,plan_id,status) values($1,'pro','active')",[c]);
    expect(await plan(token,target)).toBe('pro');
    expect((await qa.queryAs(token,'select * from contractor_subscriptions')).rows).toHaveLength(1);
    expect((await qa.queryAs(kind==='personal'?qa.otherToken:qa.ownerToken,'select * from contractor_subscriptions')).rows).toHaveLength(0);
  });
  it('owner entitlements visible, other owner and anon blocked by actual SQL privileges/RLS',async()=>{
    const s=await create(kind);await qa.deliver(s);
    const target=kind==='personal'?OWNER:OTHER;const token=kind==='personal'?qa.ownerToken:qa.otherToken;
    const c=(await qa.db.query<any>('select id from contractors where user_id=$1',[target])).rows[0].id;
    await qa.db.query("insert into contractor_entitlements values($1,'qa-read-probe')",[c]);
    expect((await qa.queryAs(token,'select * from contractor_entitlements')).rows).toHaveLength(1);
    expect((await qa.queryAs(kind==='personal'?qa.otherToken:qa.ownerToken,'select * from contractor_entitlements')).rows).toHaveLength(0);
    await expect(qa.queryAs(null,'select * from contractor_entitlements')).rejects.toThrow(/permission denied/);
    expect((await qa.db.query<{allowed:boolean}>("select has_function_privilege('anon','contractor_plan_code(uuid)','EXECUTE') allowed")).rows[0].allowed).toBe(false);
  });
});
describe.each(['personal','invited'] as const)('%s — fenêtre exacte des 12 mois, sans publication',kind=>{
  it('présence valide juste avant +12 mois, expirée juste après; profil privé, aucun abonnement',async()=>{
    const s=await create(kind);const target=kind==='personal'?OWNER:OTHER;const token=kind==='personal'?qa.ownerToken:qa.otherToken;
    expect((await qa.deliver(s)).status).toBe(200);
    expect(await plan(token,target)).toBe('presence');
    await qa.db.query("update contractor_activation_ledger set created_at=now()-interval '12 months'+interval '1 hour' where action='entry_activation_350_paid'");
    expect(await plan(token,target)).toBe('presence');
    await qa.db.query("update contractor_activation_ledger set created_at=now()-interval '12 months'-interval '1 hour' where action='entry_activation_350_paid'");
    expect(await plan(token,target)).toBeNull();
    expect((await qa.db.query('select * from contractor_subscriptions')).rows).toHaveLength(0);
    for(const row of (await qa.db.query<any>('select is_published,is_discoverable,verification_status from contractors')).rows){
      expect(row.is_published).not.toBe(true);expect(row.is_discoverable).not.toBe(true);expect(row.verification_status).not.toBe('verified');
    }
    // Isolation : l'autre compte ne voit pas ce droit.
    const other=kind==='personal'?qa.otherToken:qa.ownerToken;
    expect(await plan(other,target)).toBeNull();
  });
});
describe('invited CAD350 base never promises unverified exclusive appointments',()=>{
  it('blocks a quote-linked checkout before creating any Stripe session',async()=>{
    const r=await qa.checkout('invited',{activation_token:qa.invite({email:'qa-owner@qa.invalid'}).token,email:'qa-owner@qa.invalid',test_mode:true,quote_id:Q});
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('quote_requires_separate_checkout');
    expect(qa.sessions).toHaveLength(0);
    expect(qa.configs).toHaveLength(0);
  });
  it('creates an ordinary base entry without an appointment-package entitlement',async()=>{
    const r=await qa.checkout('invited',{activation_token:qa.invite({email:'qa-owner@qa.invalid'}).token,email:'qa-owner@qa.invalid',test_mode:true});
    expect(r.status).toBe(200);
    expect(qa.configs).toHaveLength(1);
    const c=qa.configs[0];
    expect(c.metadata.offer).toBe('entry_pack_350');
    expect(c.metadata.quote_id).toBe('');
    expect(c.metadata.guaranteed_appointments).toBe('');
    expect(c.metadata.offer_kind).toBe('');
    expect(c.line_items[0].price_data.product_data.description).toContain('aucun rendez-vous inclus ou garanti');
  });
});
describe('invited receipt retry',()=>{
  it('failed ledger delivery stays failed, retry grants presence without permanent subscription',async()=>{
    const s=await create('invited');qa.failNext('contractor_activation_ledger');
    expect((await qa.deliver(s)).status).toBe(500);
    expect((await qa.db.query('select * from contractor_subscriptions')).rows).toHaveLength(0);
    expect((await qa.deliver(s)).status).toBe(200);
    expect(await plan(qa.otherToken,OTHER)).toBe('presence');
    expect((await qa.db.query("select * from contractor_activation_ledger where action='entry_activation_350_paid'")).rows).toHaveLength(1);
    expect((await qa.db.query('select * from contractor_subscriptions')).rows).toHaveLength(0);
    // Paid != verified: payment never publishes nor makes the profile discoverable.
    expect(qa.calls).not.toContain('activate_contractor_unified');
    const c=(await qa.db.query<any>('select * from contractors')).rows;
    for(const row of c){ if('is_discoverable' in row) expect(row.is_discoverable).not.toBe(true); if('is_published' in row) expect(row.is_published).not.toBe(true); }
  });
});
describe('personalized interrupted recovery/attribution',()=>{
  it('personalized referral token never falls through into invited activation/subscription',async()=>{
    qa.peripheral.set('verified_prospect_tokens',[{token:'local-referral-token',prospect_id:'00000000-0000-4000-8000-000000000020',expires_at:new Date(Date.now()+3600000).toISOString()}]);
    const r=await qa.checkout('personal',{entryActivation:true,quoteId:Q,activationToken:'local-referral-token'},qa.ownerToken);
    expect(r.status).toBe(200);
    expect((await qa.deliver(qa.sessions[0])).status).toBe(200);
    expect(await plan()).toBe('presence');
    expect((await qa.db.query('select * from contractor_subscriptions')).rows).toHaveLength(0);
    expect(qa.calls).not.toContain('activate_contractor_unified');
    expect(qa.calls).not.toContain('record_engagement_event');
  });
  it('role failure retries same signed event with one original receipt and quote ownership preserved',async()=>{
    const s=await create('personal');qa.failNext('user_roles');
    expect((await qa.deliver(s)).status).toBe(500);
    expect((await qa.db.query("select * from contractor_activation_ledger where action='entry_activation_350_paid'")).rows).toHaveLength(1);
    expect((await qa.deliver(s)).status).toBe(200);
    expect((await qa.db.query("select * from contractor_activation_ledger where action='entry_activation_350_paid'")).rows).toHaveLength(1);
    expect((await qa.queryAs(qa.ownerToken,'select pricing_status from contractor_pricing_quotes')).rows[0].pricing_status).toBe('paid');
    expect(qa.configs[0].cancel_url).toContain('ref=LOCAL-QA');
    expect(qa.configs[0].metadata.ref).toBeUndefined(); // ref non résolu à une affiliée active : jamais écrit pour la commission
    expect(await plan()).toBe('presence');
  });
});
// Provider-free attribution regression: actual checkout and signed webhook, no live data.
it('persists campaign labels to the signed payment ledger and deduplicates replay', async()=>{
  const labels={utm_source:'microsoft',utm_medium:'cpc',utm_campaign:'entry350',utm_content:'fr-01'};
  const result=await qa.checkout('personal',{entryActivation:true,quoteId:Q,campaignAttribution:{...labels,msclkid:'not-forwarded',email:'qa@example.invalid'}},qa.ownerToken);
  expect(result.status).toBe(200);
  const session=qa.sessions[0];
  expect(session.metadata).toMatchObject(labels);
  expect(session.metadata).not.toHaveProperty('msclkid');
  expect(session.metadata).not.toHaveProperty('email');
  expect((await qa.deliver(session)).status).toBe(200);
  expect((await qa.deliver(session)).status).toBe(200);
  const receipts=(await qa.db.query<{metadata:Record<string,unknown>}>("select metadata from contractor_activation_ledger where action='entry_activation_350_paid'")).rows;
  expect(receipts).toHaveLength(1);
  expect(receipts[0].metadata).toMatchObject(labels);
},15000);
