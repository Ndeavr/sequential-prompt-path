/** Server-only ISR port. Reuses delegated Google OAuth and canonical booking writer. */
import { ISR_ID, ISR_TYPE, makeIsrLivePort, type IsrSnapshot } from "./claraSmsIsrLive.ts";
import { resolveBookingCalendar } from "./calendarDelegation.ts";
import { canWriteCalendar } from "./googleCalendarSelection.ts";
import { getGoogleAccessToken, fetchGoogleBusy } from "./googleCalendar.ts";
import { bookingTerritoryDecision, effectiveTerritoryRules, needsAddressDetail } from "./territoryRules.ts";
import type { IsrRequest } from "./claraSmsIsr.ts";
// deno-lint-ignore no-explicit-any
type Wiring={sb:any;functionsUrl:string;anonKey:string;secret:string;fetchImpl:typeof fetch;now?:()=>Date;readGoogle?:(connection:unknown,calendarId:string,from:string,to:string)=>Promise<{start:string;end:string}[]>};
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
export function buildIsrRuntime(w:Wiring){
 const {sb}=w;
 const territory=async(r:IsrRequest)=>{
  const [p,a]=await Promise.all([
   sb.from("contractor_matching_profiles").select("answers").eq("contractor_id",ISR_ID).order("updated_at",{ascending:false}).limit(1).maybeSingle(),
   sb.from("contractor_service_areas").select("city_name").eq("contractor_id",ISR_ID)
  ]);
  if(p.error||a.error||!a.data?.length)return false;
  const rules=effectiveTerritoryRules(p.data?.answers);
  // No paid geocoding for this pilot: addresses requiring it are human-reviewed.
  if(needsAddressDetail(rules,{city:r.city}))return false;
  return bookingTerritoryDecision(rules,a.data.map((x:{city_name:string})=>x.city_name),{city:r.city}).allowed;
 };
 return makeIsrLivePort({
  now:w.now??(()=>new Date()),
  async read(r,from,to):Promise<IsrSnapshot>{
   const f=from.toISOString(),t=to.toISOString();
   const [allowed,typ,hours,blackouts,constraints,cached,d]=await Promise.all([
    territory(r),
    sb.from("booking_appointment_types").select("*").eq("id",ISR_TYPE).eq("contractor_id",ISR_ID).single(),
    sb.from("booking_availability").select("day_of_week,start_time,end_time,is_active").eq("contractor_id",ISR_ID).eq("is_active",true),
    sb.from("booking_blackouts").select("start_at,end_at").eq("contractor_id",ISR_ID).gte("end_at",f).lte("start_at",t),
    sb.rpc("contractor_booking_constraints",{p_contractor_id:ISR_ID,p_from:f,p_to:t}),
    sb.rpc("contractor_busy_windows",{p_contractor_id:ISR_ID,p_from:f,p_to:t}),
    sb.from("contractor_calendar_delegations").select("calendar_connection_id,selected_calendar_id,status").eq("contractor_id",ISR_ID).eq("status","active").single()
   ]);
   if(!allowed||[typ,hours,blackouts,constraints,cached,d].some(x=>x.error||x.data==null))throw Error("isr_source_unavailable");
   const c=await sb.from("calendar_connections").select("id,user_id,connection_status,access_token_encrypted,refresh_token_encrypted,expires_at,metadata").eq("id",d.data.calendar_connection_id).eq("provider","google").single();
   if(c.error||!c.data)throw Error("isr_calendar_missing");
   const target=resolveBookingCalendar(d.data,c.data,null);
   if(target.kind!=="delegated"||!canWriteCalendar(String(c.data.metadata?.selected_calendar_access_role??"")))throw Error("isr_calendar_not_writable");
   const fresh=w.readGoogle?await w.readGoogle(c.data,target.calendarId,f,t):await (async()=>{
    if(!w.secret)throw Error("isr_calendar_secret_missing");
    const token=await getGoogleAccessToken(sb,c.data,w.secret);
    return fetchGoogleBusy(token,f,t,target.calendarId);
   })();
   const rule=constraints.data;
   if(rule.visit_capacity!==1||!Array.isArray(rule.bookings)||!Array.isArray(cached.data))throw Error("isr_constraints_unverified");
   return {allowed,type:typ.data,hours:hours.data,maxTravelMinutes:rule.max_travel_minutes??null,eveningAfter:rule.evening_after,
    busy:[...fresh,...cached.data.map((x:{starts_at:string;ends_at:string})=>({start:x.starts_at,end:x.ends_at})),...rule.bookings.map((x:{scheduled_start:string;scheduled_end:string})=>({start:x.scheduled_start,end:x.scheduled_end}))],
    blackouts:blackouts.data.map((x:{start_at:string;end_at:string})=>({start:x.start_at,end:x.end_at}))};
  },
  async claim(key){
   const id="isr-booking:"+await hash(key);
   const {error}=await sb.from("clara_sms_outbound_claims").insert({idempotency_key:id,status:"claimed"});
   return !error;
  },
  async write(r,slot,key){
   const detail="sms-isr:"+await hash(key);
   const postal=r.address.match(/[A-Z]\d[A-Z] ?\d[A-Z]\d/i)?.[0];
   if(!postal)return "uncertain";
   const address=r.address.replace(postal,"").replace(/[,;\s]+$/,"").trim();
   if(!address)return "uncertain";
   // This is the only write path; the existing endpoint revalidates territory
   // and locks the booking slot. No SMS confirmation without DB + Google proof.
   const res=await w.fetchImpl(w.functionsUrl+"/booking-confirm-slot",{method:"POST",headers:{"Content-Type":"application/json",apikey:w.anonKey,Authorization:"Bearer "+w.anonKey},signal:AbortSignal.timeout(10000),body:JSON.stringify({
    contractor_id:ISR_ID,appointment_type_id:ISR_TYPE,start:slot.start,end:slot.end,client_name:r.name,client_phone:r.phone,address_line1:address,city:r.city,province:"QC",postal_code:postal,requested_notes:r.service,source:"sms",source_detail:detail
   })});
   if(res.status===409)return "unavailable";
   if(!res.ok)return "uncertain";
   const body=await res.json();
   if(body.status!=="confirmed"||body.calendar_push!=="written"||typeof body.booking_id!=="string")return "uncertain";
   const proof=await sb.from("smart_bookings").select("id,status,google_calendar_event_id,scheduled_start,scheduled_end").eq("id",body.booking_id).eq("contractor_id",ISR_ID).eq("source_detail",detail).eq("client_phone",r.phone).maybeSingle();
   return !proof.error&&proof.data?.status==="confirmed"&&proof.data.google_calendar_event_id&&Date.parse(proof.data.scheduled_start)===Date.parse(slot.start)&&Date.parse(proof.data.scheduled_end)===Date.parse(slot.end)?"confirmed":"uncertain";
  }
 });
}
