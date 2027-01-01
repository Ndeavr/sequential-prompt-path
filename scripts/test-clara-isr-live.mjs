/** No network, no Google write, no production DB mutation. Optional read-only snapshot
 * provided outside the repository, containing only timing and configuration. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeIsrLivePort,isrCandidates,ISR_ID,ISR_TYPE} from '../supabase/functions/_shared/claraSmsIsrLive.ts';
import {routeClaraSms} from '../supabase/functions/_shared/claraSmsRouter.ts';
const now=new Date('2027-01-01T18:00:00Z');
const snapshot={allowed:true,type:{id:ISR_TYPE,contractor_id:ISR_ID,is_active:true,is_free:true,supports_alex_booking:true,requires_deposit:false,requires_manual_approval:false,requires_photos:false,requires_documents:false,requires_prequalification:false,duration_minutes:60,buffer_before_minutes:0,buffer_after_minutes:15,travel_padding_minutes:15,min_notice_hours:4,max_daily_count:5,allows_same_day:false,price_amount:0},hours:[1,2,3,4,5,6].map(day_of_week=>({day_of_week,start_time:'11:00',end_time:day_of_week===6?'14:00':'21:00',is_active:true})),busy:[],blackouts:[],maxTravelMinutes:null,eveningAfter:'19:00'};
const req={phone:'+15550100123',name:'Test Fixture',address:'123 Rue Test H1H 1H1',city:'Laval',service:'attic_insulation'};
const day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Toronto'}).format(new Date(d));
function world(snap=snapshot){
 let data=structuredClone(snap),writes=0,reads=0,mode='confirmed';const claims=new Set();
 const port=makeIsrLivePort({now:()=>now,read:async()=>{reads++;return structuredClone(data)},claim:async key=>{if(claims.has(key))return false;claims.add(key);return true},write:async()=>{writes++;return mode}});
 return {port,stats:()=>({writes,reads}),data:()=>data,mode:v=>mode=v};
}
test('candidate respects 60min, timezone, business hours and no same day',()=>{
 const candidates=isrCandidates(snapshot,now,'fr');
 assert.ok(candidates.length);assert.ok(candidates.every(x=>day(x.id)>day(now)));
 assert.ok(candidates.every(x=>[16,18,20,22].includes(new Date(x.id).getUTCHours())));
});
test('real busy day excluded even if cache empty',()=>{
 const s=structuredClone(snapshot);s.busy=[{start:'2027-01-02T17:00:00Z',end:'2027-01-02T18:00:00Z'}];
 assert.ok(isrCandidates(s,now,'fr').every(x=>day(x.id)!=='2027-01-02'));
});
test('blackouts and buffer enforced',()=>{
 const s=structuredClone(snapshot);s.blackouts=[{start:'2027-01-02T15:40:00Z',end:'2027-01-02T16:05:00Z'}];
 assert.ok(!isrCandidates(s,now,'en').some(x=>x.id==='2027-01-02T16:00:00.000Z'));
});
test('paid or territorial uncertainty fail closed',()=>{
 for(const s of [{...snapshot,allowed:false},{...snapshot,maxTravelMinutes:20},{...snapshot,type:{...snapshot.type,price_amount:10}},{...snapshot,type:{...snapshot.type,requires_manual_approval:true}}])assert.equal(isrCandidates(s,now,'en').length,0);
});
test('no evening slot offered',()=>assert.ok(isrCandidates({...snapshot,eveningAfter:'14:00'},now,'en').every(x=>new Date(x.id).getUTCHours()<=18)));
test('one choice per day, maximum 3',async()=>{const s=await world().port.slots(req,'en');assert.equal(s.length,3);assert.equal(new Set(s.map(x=>day(x.id))).size,3);});
test('fresh recheck prevents a newly occupied slot before write',async()=>{
 const w=world(),[slot]=await w.port.slots(req,'fr');w.data().busy.push({start:slot.id,end:new Date(Date.parse(slot.id)+3600000).toISOString()});
 assert.equal(await w.port.confirm(req,slot.id,'session'),'unavailable');assert.equal(w.stats().writes,0);
});
test('parallel session confirmation only calls writer once',async()=>{
 const w=world(),[slot]=await w.port.slots(req,'en');const results=await Promise.all([w.port.confirm(req,slot.id,'same'),w.port.confirm(req,slot.id,'same')]);
 assert.deepEqual(results.sort(),['confirmed','uncertain']);assert.equal(w.stats().writes,1);assert.equal(w.stats().reads,2);
});
test('uncertain writer is never retried',async()=>{
 const w=world(),[slot]=await w.port.slots(req,'en');w.mode('uncertain');assert.equal(await w.port.confirm(req,slot.id,'same'),'uncertain');assert.equal(await w.port.confirm(req,slot.id,'same'),'uncertain');assert.equal(w.stats().writes,1);
});
const external=process.env.ISR_READONLY_SNAPSHOT?JSON.parse(readFileSync(process.env.ISR_READONLY_SNAPSHOT,'utf8')):null;
for(const lang of ['fr','en']){
 test('complete live-mode logic '+lang+(external?' with read-only real snapshot':' with synthetic snapshot')+' and intercepted writer',async()=>{
  const w=world(external??snapshot);let c=null,out=[];
  const deps={flags:{enabled:true,dryRun:false},now:()=>now,
   store:{loadConversation:async()=>structuredClone(c),saveConversation:async v=>{c=structuredClone(v)},isSuppressed:async()=>false,queueHuman:async()=>{},claimOutbound:async()=>true,settleOutbound:async()=>{}},crm:{isInternalTest:async()=>false,hasOutreachThread:async()=>false},identity:{verifiedLink:async()=>null},isr:w.port,transport:{send:async(_phone,body)=>{out.push(body);return 'sent'}}};
  let n=0;const send=body=>routeClaraSms({sid:String(++n),from:req.phone,to:'+14503286776',body,numMedia:0,intent:'general'},deps);
  for(const [body,action] of [['ISR '+lang.toUpperCase(),'isr_service'],['1','isr_city'],['Laval','isr_address'],[req.address,'isr_name'],[req.name,'isr_slots'],['1','isr_confirmed']])assert.equal((await send(body)).action,action);
  assert.equal(w.stats().writes,1);assert.equal(w.stats().reads,2);assert.match(out.at(-1),lang==='fr'?/confirmé/:/confirmed/);
 });
}
import {buildIsrRuntime} from '../supabase/functions/_shared/claraSmsIsrRuntime.ts';
test('runtime uses exact delegation, freebusy and canonical writer; requires Google proof',async()=>{
 let requested=0,invoked=0,proof=true,claims=new Set();
 const snap=external??snapshot;
 const tables={
 contractor_matching_profiles:{answers:{}},contractor_service_areas:[{city_name:"Laval"}],
 booking_appointment_types:snap.type,booking_availability:snap.hours,booking_blackouts:snap.blackouts.map(w=>({start_at:w.start,end_at:w.end})),
 contractor_calendar_delegations:{calendar_connection_id:"fake-connection",selected_calendar_id:"fake-calendar",status:"active"},
 calendar_connections:{id:"fake-connection",user_id:"fake-user",connection_status:"connected",metadata:{selected_calendar_id:"fake-calendar",selected_calendar_access_role:"owner"}},
 smart_bookings:null};
 const sb={from(name){let insert=null;const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,gte:()=>q,lte:()=>q,
 maybeSingle:async()=>({data:tables[name],error:null}),single:async()=>({data:tables[name],error:null}),
 insert:async(v)=>{insert=v;if(claims.has(v.idempotency_key))return {error:{code:'23505'}};claims.add(v.idempotency_key);return {error:null}},
 then(resolve){resolve({data:tables[name],error:null})}};return q},
 rpc:async(name)=>({data:name==='contractor_booking_constraints'?{visit_capacity:1,bookings:[],max_travel_minutes:null,evening_after:'19:00'}:[],error:null})};
 const runtime=buildIsrRuntime({sb,functionsUrl:'https://example.test/functions/v1',anonKey:'fake',secret:'fake',now:()=>now,
  readGoogle:async(_connection,id)=>{assert.equal(id,'fake-calendar');requested++;return snap.busy;},
  fetchImpl:async(url,init)=>{invoked++;assert.match(url,/booking-confirm-slot$/);const b=JSON.parse(init.body);assert.equal(b.contractor_id,ISR_ID);assert.equal(b.appointment_type_id,ISR_TYPE);assert.equal(b.source,'sms');assert.match(b.source_detail,/^sms-isr:[a-f0-9]{64}$/);assert.equal(b.client_phone,req.phone);
   tables.smart_bookings={id:'fake-booking',status:'confirmed',google_calendar_event_id:proof?'fake-event':null,scheduled_start:b.start,scheduled_end:b.end};
   return Response.json({booking_id:'fake-booking',status:'confirmed',calendar_push:'written'});}});
 const [slot]=await runtime.slots(req,'fr');assert.ok(slot);
 assert.equal(await runtime.confirm(req,slot.id,'one'),'confirmed');
 proof=false;
 assert.equal(await runtime.confirm(req,slot.id,'two'),'uncertain');
 assert.equal(invoked,2);assert.equal(requested,3);
});
