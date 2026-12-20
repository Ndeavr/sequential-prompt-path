import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getGoogleAccessToken } from "../_shared/googleCalendar.ts";
import { resolveBookingCalendar } from "../_shared/calendarDelegation.ts";

const ISR = "0abadcb7-3524-4db0-92ff-a73db8a443be";
const headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Cache-Control":"no-store"};
const reply = (days:string[], blocked:string[]=[]) => Response.json({days,blocked},{headers});
const key = (v:string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/^st /,"saint ").replace(/^ste /,"sainte ");
const day = (v:string) => new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Toronto"}).format(new Date(v));
const localities = (v:string) => {
  const parts=v.split(",").map(key);
  if(parts.length===1) return parts[0];
  const qc=parts.findIndex(x=>/^(qc|quebec)( |$)/.test(x));
  return qc>0 ? parts[qc-1] : "";
};
// Only return compatible dates. Never persist or return Google locations.
Deno.serve(async req=>{
  if(req.method==="OPTIONS") return new Response(null,{headers});
  if(req.method!=="POST") return reply([]);
  try {
    const {city}=await req.json();
    if(typeof city!=="string" || city.length>80 || key(city).length<3) return reply([]);
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data:d}=await db.from("contractor_calendar_delegations").select("calendar_connection_id,selected_calendar_id,status").eq("contractor_id",ISR).eq("status","active").single();
    if(!d) return reply([]);
    const {data:c}=await db.from("calendar_connections").select("id,user_id,connection_status,access_token_encrypted,refresh_token_encrypted,expires_at,metadata").eq("id",d.calendar_connection_id).eq("provider","google").single();
    const target=resolveBookingCalendar(d,c,null);
    if(!c || target.kind!=="delegated") return reply([]);
    const secret=Deno.env.get("CALENDAR_TOKEN_ENCRYPTION_KEY")||Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")||"";
    const token=await getGoogleAccessToken(db as unknown as Parameters<typeof getGoogleAccessToken>[0],c as never,secret);
    const start=new Date().toISOString(),end=new Date(Date.now()+32*86400000).toISOString();
    const query=new URLSearchParams({timeMin:start,timeMax:end,singleEvents:"true",maxResults:"500",fields:"nextPageToken,items(start,end,location,transparency,status)"});
    const res=await fetch("https://www.googleapis.com/calendar/v3/calendars/"+encodeURIComponent(target.calendarId)+"/events?"+query,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(6000)});
    if(!res.ok) return reply([]);
    const events=await res.json();
    if(events.nextPageToken || !Array.isArray(events.items)) return reply([]);
    const {data:visits,error}=await db.from("smart_bookings").select("city,scheduled_start,scheduled_end").eq("contractor_id",ISR).lt("scheduled_start",end).gt("scheduled_end",start).limit(501);
    if(error || !visits || visits.length>=501) return reply([]);
    const matches=new Set<string>(), rejected=new Set<string>(), windows=new Set<string>();
    function visit(a:string,b:string,town:string){
      const k=day(a);
      if(k!==day(b)) throw Error("multi-day");
      if(key(town)===key(city)) matches.add(k); else rejected.add(k);
      windows.add(Date.parse(a)+"/"+Date.parse(b));
    }
    for(const e of events.items){
      if(e.status==="cancelled"||e.transparency==="transparent") continue;
      if(e.start?.date && e.end?.date){
        for(let i=0;i<33;i++){
          const date=day(new Date(Date.now()+i*86400000).toISOString());
          if(date>=e.start.date && date<e.end.date) rejected.add(date);
        }
        continue;
      }
      if(!e.start?.dateTime||!e.end?.dateTime) return reply([]);
      visit(e.start.dateTime,e.end.dateTime,localities(e.location||""));
    }
    for(const v of visits) visit(v.scheduled_start,v.scheduled_end,v.city||"");
    const {data:busy,error:busyError}=await db.rpc("contractor_busy_windows",{p_contractor_id:ISR,p_from:start,p_to:end});
    if(busyError||!busy) return reply([]);
    const synced=new Set<string>();
    for(const w of busy){
      const id=Date.parse(w.starts_at)+"/"+Date.parse(w.ends_at);
      if(!windows.has(id)) rejected.add(day(w.starts_at));
      synced.add(id);
    }
    for(const id of windows) if(!synced.has(id)) rejected.add(day(new Date(Number(id.split("/")[0])).toISOString()));
    return reply([...matches].filter(x=>!rejected.has(x)),[...rejected]);
  }catch{return reply([])}
});
