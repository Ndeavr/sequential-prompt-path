import { supabase } from "@/integrations/supabase/client";
import { applyHoursToAvailability, parseBookingPreferences } from "./clara/claraBookingPreferences";
import type { AvailabilitySlot } from "./bookingSlotEngine";

export const timing = {
  duration_minutes: 60, buffer_before_minutes: 15, buffer_after_minutes: 15,
  min_notice_hours: 4, max_daily_count: 3, travel_padding_minutes: 15,
};
export const initialPolicy = {
  timing, max_evenings_per_week: 2 as number|null, max_travel_minutes: 45 as number|null,
  prefer_compact_schedule: true,
  hours: [1,2,3,4,5,6,0].map(day_of_week => ({
    day_of_week, start_time:"08:00", end_time:"20:00", is_active: day_of_week > 0 && day_of_week < 6,
  })),
};
export type Policy = typeof initialPolicy;
export function week(rows: AvailabilitySlot[]) {
  return initialPolicy.hours.map(d => {
    const a = rows.find(r => r.day_of_week === d.day_of_week);
    return a ? {day_of_week:d.day_of_week, start_time:a.start_time.slice(0,5),
      end_time:a.end_time.slice(0,5), is_active:a.is_active} : {...d,is_active:false};
  });
}
export function validPolicy(p:Policy) {
  const between = (n:number,min:number,max:number) => Number.isInteger(n) && n>=min && n<=max;
  const t=p.timing;
  return between(t.duration_minutes,5,480) && between(t.max_daily_count,1,100) &&
    between(t.min_notice_hours,0,8760) && [t.buffer_before_minutes,t.buffer_after_minutes,t.travel_padding_minutes].every(n=>between(n,0,240)) &&
    (p.max_evenings_per_week===null || between(p.max_evenings_per_week,0,7)) &&
    (p.max_travel_minutes===null || between(p.max_travel_minutes,5,240)) &&
    typeof p.prefer_compact_schedule==='boolean' && p.hours.length===7 &&
    new Set(p.hours.map(h=>h.day_of_week)).size===7 &&
    p.hours.every(h=> between(h.day_of_week,0,6) && typeof h.is_active==='boolean' &&
      [h.start_time,h.end_time].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) && h.start_time<h.end_time);
}
// Public, admin-written template only. No identity, voice transcript or customer fields.
const path="booking/default-estimate-v1.json";
export async function readTemplate():Promise<Policy> {
  const bucket=supabase.storage.from("media-assets");
  const listing=await bucket.list("booking",{search:"default-estimate-v1.json"});
  if(listing.error) throw listing.error;
  if(!listing.data.some(f=>f.name==="default-estimate-v1.json")) return initialPolicy;
  const {data,error}=await bucket.download(path);
  if(error) {
    if(/not found|does not exist/i.test(error.message)) return initialPolicy;
    throw error;
  }
  const p=JSON.parse(await data.text());
  if(!validPolicy(p)) throw Error("template");
  return p;
}
export async function publishTemplate(p:Policy) {
  if(!validPolicy(p)) throw Error("invalid");
  const {error}=await supabase.storage.from("media-assets").upload(path,
    new Blob([JSON.stringify(p)],{type:"application/json"}),{upsert:true,cacheControl:"0"});
  if(error) throw error;
}
export function dictate(p:Policy,text:string) {
  const s=text.toLowerCase().replace(/\btrois\b/g,"3").replace(/\bquatre\b/g,"4").replace(/\bdeux\b/g,"2");
  const parsed=parseBookingPreferences(s.replace(/,| et jamais/g,". "));
  const t={...p.timing};
  const duration=s.match(/(?:soumissions?|durée|visites?|rendez-vous)\s*(?:de\s*)?(\d+)\s*min/);
  const cap=s.match(/(?:pas plus de|max(?:imum)?|au plus)?\s*(\d+)\s*(?:(?:rendez-vous|visites?|soumissions?|rdv)\s*)?par jour/);
  const buffer=s.match(/(?:buffer|marge|tampon)\s*(?:de\s*)?(\d+)\s*min(?:utes?)?\s*(avant|après)?/);
  if(duration) t.duration_minutes=Number(duration[1]);
  if(cap) t.max_daily_count=Number(cap[1]);
  if(buffer && buffer[2]!=="après") t.buffer_before_minutes=Number(buffer[1]);
  if(buffer && buffer[2]!=="avant") t.buffer_after_minutes=Number(buffer[1]);
  const hours=week(applyHoursToAvailability(p.hours,parsed.hours));
  for(const h of hours) {
    const name=["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"][h.day_of_week];
    const m=s.match(new RegExp("(?:jamais|pas) (?:le )?"+name+"( soir| matin)?"));
    if(!m) continue;
    if(m[1]===" soir" && h.start_time<"17:00") h.end_time=h.end_time>"17:00"?"17:00":h.end_time;
    else if(m[1]===" matin" && h.end_time>"12:00") h.start_time=h.start_time<"12:00"?"12:00":h.start_time;
    else h.is_active=false;
  }
  return {...p,timing:t,hours,max_evenings_per_week:parsed.maxEveningsPerWeek??p.max_evenings_per_week,
    max_travel_minutes:parsed.maxTravelMinutes??p.max_travel_minutes,
    prefer_compact_schedule:parsed.preferCompactSchedule||p.prefer_compact_schedule};
}
