/** Conservative ISR SMS integration. Live Google reads and the canonical writer
 * are injected; importing this module cannot write an appointment.
 * The pilot offers only completely unoccupied days: no unverified route/ETA.
 */
import type { Lang } from "./claraSmsRouter.ts";
import type { IsrBookingPort, IsrRequest, IsrSlot } from "./claraSmsIsr.ts";
export const ISR_ID="0abadcb7-3524-4db0-92ff-a73db8a443be";
export const ISR_TYPE="6e0dc966-6fd4-4737-97ae-c1083e000035";
export type Window={start:string;end:string};
export interface IsrSnapshot {
  allowed:boolean;
  type:{id:string;contractor_id:string;is_active:boolean;is_free:boolean;supports_alex_booking:boolean;requires_deposit:boolean;requires_manual_approval:boolean;requires_photos:boolean;requires_documents:boolean;requires_prequalification:boolean;duration_minutes:number;buffer_before_minutes:number;buffer_after_minutes:number;travel_padding_minutes:number;min_notice_hours:number;max_daily_count:number;allows_same_day:boolean;price_amount:number};
  hours:{day_of_week:number;start_time:string;end_time:string;is_active:boolean}[];
  busy:Window[]; blackouts:Window[];
  maxTravelMinutes:number|null;
  eveningAfter:string;
}
export type LiveServices={
  read(request:IsrRequest,from:Date,to:Date):Promise<IsrSnapshot>;
  claim(key:string):Promise<boolean>;
  write(request:IsrRequest,slot:{start:string;end:string},key:string):Promise<"confirmed"|"unavailable"|"uncertain">;
  now():Date;
};
const dayFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"});
const wallFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
const day=(d:Date)=>dayFmt.format(d);
function wallLocal(d:string,h:number):number{
 const [y,m,da]=d.split("-").map(Number), target=Date.UTC(y,m-1,da,h,0);
 let v=target;
 for(let i=0;i<3;i++){const p=Object.fromEntries(wallFmt.formatToParts(new Date(v)).map(x=>[x.type,x.value]));v+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);}
 return v;
}
const hhmm=(s:string)=>{const [h,m]=s.split(":").map(Number);return h*60+m;};
const valid=(w:Window)=>Number.isFinite(Date.parse(w.start))&&Number.isFinite(Date.parse(w.end))&&Date.parse(w.end)>Date.parse(w.start);
const overlaps=(w:Window,s:number,e:number)=>Date.parse(w.start)<e&&Date.parse(w.end)>s;
export function isrCandidates(snapshot:IsrSnapshot,now:Date,lang:Lang,horizon=14):IsrSlot[]{
 const t=snapshot.type;
 if(!snapshot.allowed||snapshot.maxTravelMinutes!==null||t.id!==ISR_TYPE||t.contractor_id!==ISR_ID||!t.is_active||!t.is_free||t.price_amount!==0||!t.supports_alex_booking||t.requires_deposit||t.requires_manual_approval||t.requires_photos||t.requires_documents||t.requires_prequalification||t.duration_minutes!==60||t.max_daily_count<1)return [];
 if(![t.buffer_before_minutes,t.buffer_after_minutes,t.travel_padding_minutes,t.min_notice_hours].every(n=>Number.isFinite(n)&&n>=0))return [];
 if(![...snapshot.busy,...snapshot.blackouts].every(valid)||!/^\d{2}:\d{2}(:\d{2})?$/.test(snapshot.eveningAfter))return [];
 const found:IsrSlot[]=[];
 const today=day(now);
 let anchor=Date.parse(today+"T12:00:00Z");
 const labels=new Intl.DateTimeFormat(lang==="fr"?"fr-CA":"en-CA",{timeZone:"America/Toronto",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
 for(let d=0;d<horizon;d++,anchor+=86400000){
  const date=new Date(anchor).toISOString().slice(0,10);
  if(!t.allows_same_day&&date===today)continue;
  const next=new Date(anchor+86400000).toISOString().slice(0,10);
  // Reject the entire occupied day to respect ISR's city grouping and avoid
  // claiming route compatibility on a read-only free/busy result.
  if(snapshot.busy.some(w=>overlaps(w,wallLocal(date,0),wallLocal(next,0))))continue;
  const h=snapshot.hours.find(x=>x.is_active&&x.day_of_week===new Date(anchor).getUTCDay());
  if(!h)continue;
  for(const hour of [11,13,15,17]){
   const start=wallLocal(date,hour),end=start+t.duration_minutes*60000;
   if(hour*60<hhmm(h.start_time)||hour*60+t.duration_minutes>hhmm(h.end_time)||hour*60+t.duration_minutes>hhmm(snapshot.eveningAfter)||start<+now+t.min_notice_hours*3600000)continue;
   const blockStart=start-(t.buffer_before_minutes+t.travel_padding_minutes)*60000,blockEnd=end+t.buffer_after_minutes*60000;
   if([...snapshot.busy,...snapshot.blackouts].some(w=>overlaps(w,blockStart,blockEnd)))continue;
   found.push({id:new Date(start).toISOString(),label:labels.format(new Date(start))});
  }
 }
 return found;
}
export function makeIsrLivePort(services:LiveServices):IsrBookingPort{
 const read=async(r:IsrRequest,lang:Lang)=>{const now=services.now();return isrCandidates(await services.read(r,new Date(+now-86400000),new Date(+now+16*86400000)),now,lang);};
 return {
  async slots(r,lang){
   const candidates=await read(r,lang);
   const used=new Set<string>();
   return candidates.filter(s=>{const k=day(new Date(s.id));if(used.has(k))return false;used.add(k);return true;}).slice(0,3);
  },
  async confirm(r,id,key){
   // Session-level claim is atomic and independent of provider MessageSid.
   // Never replay an uncertain write; a human reconciles the canonical booking.
   if(!(await services.claim(key)))return "uncertain";
   const candidates=await read(r,"fr");
   if(!candidates.some(s=>s.id===id))return "unavailable";
   return services.write(r,{start:id,end:new Date(Date.parse(id)+3600000).toISOString()},key);
  }
 };
}
