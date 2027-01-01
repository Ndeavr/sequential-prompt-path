import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processTwilioInbound} from '../supabase/functions/_shared/claraSmsRouter.ts';
import {isrSimulationPort} from '../supabase/functions/_shared/claraSmsIsr.ts';
import {classifyInbound} from '../supabase/functions/_shared/smsInbound.ts';
import {computeTwilioSignature,isValidTwilioSignature} from '../supabase/functions/_shared/twilioSignature.ts';
const URL='https://example.test/twilio-inbound', TOKEN='sandbox-test-only';
function fixture(opts={}){
 let now=new Date('2027-01-04T15:00:00Z'), n=0, confirmed=0,sent=0,review=0;
 const seen=new Set(), out=new Set(), conversations=new Map(), suppressed=new Set();
 const phone='+15550100101';
 const port=isrSimulationPort(()=>now);
 const deps={flags:{enabled:true,dryRun:true},now:()=>now,
 store:{claimInbound:async x=>!seen.has(x)&&!!seen.add(x), isSuppressed:async x=>suppressed.has(x),
 suppressEverywhere:async x=>suppressed.add(x),queueStartReview:async()=>{},queueHuman:async()=>{review++},
 loadConversation:async k=>structuredClone(conversations.get(k)??null),saveConversation:async c=>conversations.set(c.key,structuredClone(c)),
 claimOutbound:async x=>!out.has(x)&&!!out.add(x),settleOutbound:async()=>{}},
 crm:{isInternalTest:async()=>!!opts.internal,hasOutreachThread:async()=>!!opts.outreach},
 identity:{verifiedLink:async()=>opts.role?{userId:'test-user',role:opts.role}:null,handoffLink:async()=>null,linkedContext:async()=>null},
 ai:{reply:async()=> 'Generic reply'},calendar:{slots:async()=>[],confirm:async()=>false,cancel:async()=>false},
 activation:{link:()=>'',liveVerified:async()=>false},
 isr:{slots:opts.noSlots?async()=>[]:port.slots,confirm:async(...args)=>{confirmed++;return opts.status??port.confirm(...args)}},
 transport:{send:async()=>{sent++;return 'sent'}},...opts.deps};
 async function sms(body,{sid,signature,from=phone}={}){
  const params={MessageSid:sid??'SM'+(++n).toString(16).padStart(32,'0'),From:from,To:'+14503286776',Body:body,NumMedia:'0'};
  return processTwilioInbound({method:'POST',contentType:'application/x-www-form-urlencoded',signature:signature??await computeTwilioSignature(URL,params,TOKEN),params},{publicUrl:URL,authToken:TOKEN,verify:isValidTwilioSignature,classify:classifyInbound},deps);
 }
 async function qualify(lang='fr',city='Laval'){await sms('ISR '+lang.toUpperCase());await sms('1');await sms(city);await sms('123 Rue Test H1H 1H1');return sms('Alex Test');}
 return {sms,qualify,deps,advance:ms=>now=new Date(+now+ms),stats:()=>({confirmed,sent,review}),conversations};
}
for (const lang of ['fr','en']) test('signed full journey '+lang,async()=>{
 const w=fixture();
 const first=await w.sms('ISR '+lang.toUpperCase());
 assert.match(first.reply,lang==='fr'?/Bonjour/:/Hi/);
 for(const [input,action] of [['1','isr_city'],['Laval','isr_address'],['123 Rue Test H1H 1H1','isr_name'],['Alex Test','isr_slots'],['2','isr_simulated_confirmed']]){
  const r=await w.sms(input);assert.equal(r.action,action);assert.equal(r.outbound,'dry_run');assert.match(r.reply,/SIMULATION/);
 }
 assert.deepEqual(w.stats(),{confirmed:1,sent:0,review:0});
 assert.equal((await w.sms('2')).action,'isr_complete');
});
test('default FR, case and punctuation',async()=>assert.match((await fixture().sms(' isr! ')).reply,/Bonjour/));
test('language switch without consuming answer',async()=>{const w=fixture();await w.sms('ISR');await w.sms('1');assert.match((await w.sms('English please')).reply,/Which city/);assert.equal((await w.sms('Laval')).action,'isr_address');});
test('signature rejected',async()=>assert.equal((await fixture().sms('ISR',{signature:'wrong'})).http,403));
test('repeated SID',async()=>{const w=fixture(),sid='SM'+'a'.repeat(32);await w.sms('ISR',{sid});assert.equal((await w.sms('ISR',{sid})).action,'duplicate_ignored');});
test('STOP blocks subsequent ISR',async()=>{const w=fixture();await w.sms('STOP');assert.equal((await w.sms('ISR')).action,'suppressed_no_reply');});
test('test actor excluded',async()=>assert.equal((await fixture({internal:true}).sms('ISR')).action,'internal_test_excluded'));
test('existing outreach excluded',async()=>assert.equal((await fixture({outreach:true}).sms('ISR')).action,'outreach_reply_human_queue'));
test('no slots: no confirmation',async()=>{const w=fixture({noSlots:true});assert.equal((await w.qualify()).action,'isr_needs_review');assert.equal(w.stats().confirmed,0);});
test('outside fixture territory: no slots',async()=>{const w=fixture();assert.equal((await w.qualify('fr','Québec')).action,'isr_needs_review');});
test('unsupported service',async()=>{const w=fixture();await w.sms('ISR');assert.equal((await w.sms('4')).action,'isr_unsupported');});
test('expired choices',async()=>{const w=fixture();await w.qualify();w.advance(16*60*1000);assert.equal((await w.sms('1')).action,'isr_expired');assert.equal(w.stats().confirmed,0);});
test('slot collision',async()=>{const w=fixture({status:'unavailable'});await w.qualify();assert.equal((await w.sms('1')).action,'isr_slot_unavailable');});
test('uncertain booking is not confirmed',async()=>{const w=fixture({status:'uncertain'});await w.qualify();assert.equal((await w.sms('1')).action,'isr_needs_review');});
test('invalid address and arbitrary slot not accepted',async()=>{const w=fixture();await w.sms('ISR');await w.sms('1');await w.sms('Laval');assert.equal((await w.sms('not an address')).action,'isr_retry');await w.sms('123 Rue Test H1H 1H1');await w.sms('Alex Test');assert.equal((await w.sms('9')).action,'isr_retry');assert.equal(w.stats().confirmed,0);});
test('disabled flag before routing',async()=>{const w=fixture({deps:{flags:{enabled:false,dryRun:true}}});assert.equal((await w.sms('ISR')).action,'clara_sms_disabled');});
test('live booking disabled',async()=>{const w=fixture({deps:{flags:{enabled:true,dryRun:false},isr:undefined}});assert.equal((await w.sms('ISR')).action,'isr_needs_review');assert.equal(w.stats().confirmed,0);});
test('verified contractor not taken over',async()=>assert.notEqual((await fixture({role:'contractor'}).sms('ISR')).action,'isr_service'));
test('generic Clara remains generic',async()=>{const w=fixture();assert.equal((await w.sms('Clara')).action,'clara_reply');});
