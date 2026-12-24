import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getGoogleAccessToken, fetchGoogleBusy } from "../_shared/googleCalendar.ts";
import { resolveBookingCalendar } from "../_shared/calendarDelegation.ts";
import { rank, windowRule, type Stop } from "./rank.ts";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{headers,status});
// Bound repeated refreshes within a worker. Provider quotas still apply across workers.
const lastRequest=new Map<string,number[]>();
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers});
  if(req.method!=="POST")return reply({},405);
  try {
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data:{user}}=await db.auth.getUser((req.headers.get("Authorization")||"").replace(/^Bearer /i,""));
    if(!user)return reply({},401);
    const {id,typeId,starts,address,city,statusOnly,checkId}=await req.json();
    if(typeof id!=="string"||!/^[-a-f0-9]{36}$/i.test(id))return reply({},400);
    const {data:c,error}=await db.from("contractors").select("user_id,is_published,booking_enabled,is_accepting_appointments,booking_horizon_days").eq("id",id).single();
    if(error||!c||(statusOnly?c.user_id!==user.id:!c.is_published||!c.booking_enabled||!c.is_accepting_appointments))return reply({},403);
    const {data:d,error:de}=await db.from("contractor_calendar_delegations").select("calendar_connection_id,selected_calendar_id,status").eq("contractor_id",id).eq("status","active").maybeSingle();
    if(de)throw de;
    const calendar=db.from("calendar_connections").select("id,user_id,connection_status,access_token_encrypted,refresh_token_encrypted,expires_at,metadata").eq("provider","google").eq("connection_status","connected");
    const {data:conn,error:ce}=await (d?calendar.eq("id",d.calendar_connection_id):calendar.eq("user_id",c.user_id)).maybeSingle();
    if(ce)throw ce;
    const target=resolveBookingCalendar(d,d?conn:null,d?null:conn);
    if(statusOnly)return reply({connected:target.kind!=="none",delegated:target.kind==="delegated"});
    if(target.kind==="none"||!conn)return reply({unavailable:true});
    if(!Array.isArray(starts)||starts.length>1600||!starts.every(Number.isSafeInteger)||typeof address!=="string"||!address.trim()||address.length>240||typeof city!=="string"||!city.trim()||city.length>100)return reply({},400);
    const stamp=Date.now();
    for(const [uid,ts] of lastRequest)if(stamp-ts[ts.length-1]>60000)lastRequest.delete(uid);
    const recent=(lastRequest.get(user.id)||[]).filter(ts=>stamp-ts<60000);
    if(recent.length>=6)return reply({},429);
    lastRequest.set(user.id,[...recent,stamp]);
    const now=Date.now(), until=now+Math.min(16,c.booking_horizon_days??16)*86400000;
    const from=new Date(now-86400000).toISOString(), to=new Date(until+86400000).toISOString();
    const [type,rules,bookings,appointments]=await Promise.all([
      db.from("booking_appointment_types").select("max_daily_count,duration_minutes,buffer_before_minutes,buffer_after_minutes,travel_padding_minutes,min_notice_hours").eq("contractor_id",id).eq("id",typeId).eq("is_active",true).single(),
      db.from("contractor_booking_rules").select("max_travel_minutes").eq("contractor_id",id).maybeSingle(),
      db.from("smart_bookings").select("id,scheduled_start,scheduled_end,buffer_before_minutes,buffer_after_minutes,address_line1,city").eq("contractor_id",id).in("status",["pending","pending_payment","confirmed","en_route"]).gt("scheduled_end",from).lt("scheduled_start",to),
      db.from("appointments").select("scheduled_at,ends_at,status").eq("contractor_id",id).gte("scheduled_at",from).lt("scheduled_at",to)
    ]);
    if(type.error||rules.error||bookings.error||appointments.error||!type.data)throw Error();
    const t=type.data;
    const token=await getGoogleAccessToken(db as unknown as Parameters<typeof getGoogleAccessToken>[0],conn as never,Deno.env.get("CALENDAR_TOKEN_ENCRYPTION_KEY")||Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")||"");
    const busy=await fetchGoogleBusy(token,from,to,target.calendarId);
    const visits:Stop[]=bookings.data.map(v=>({start:Date.parse(v.scheduled_start),end:Date.parse(v.scheduled_end),before:v.buffer_before_minutes,after:v.buffer_after_minutes,place:v.address_line1&&v.city?[v.address_line1,v.city,"Québec, Canada"].join(", "):undefined}));
    for(const a of appointments.data)if(!["cancelled","canceled","declined","rejected"].includes(a.status)){
      const start=Date.parse(a.scheduled_at);
      if(!visits.some(v=>v.start===start&&v.end===Date.parse(a.ends_at)))visits.push({start,end:a.ends_at?Date.parse(a.ends_at):start+86400000});
    }
    // Only ISR's explicitly delegated business calendar uses event locations.
    // Neither locations nor route durations are sent to the browser.
    if(id==="0abadcb7-3524-4db0-92ff-a73db8a443be"&&target.kind==="delegated"&&busy.length){
      const params=new URLSearchParams({timeMin:from,timeMax:to,singleEvents:"true",maxResults:"500",fields:"nextPageToken,items(start,end,location,transparency,status)"});
      const response=await fetch("https://www.googleapis.com/calendar/v3/calendars/"+encodeURIComponent(target.calendarId)+"/events?"+params,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(6000)});
      if(response.ok){
        const events=await response.json();
        if(!events.nextPageToken&&Array.isArray(events.items))for(const e of events.items){
          if(e.status==="cancelled"||e.transparency==="transparent"||!e.start?.dateTime||!e.end?.dateTime)continue;
          const start=Date.parse(e.start.dateTime),end=Date.parse(e.end.dateTime);
          if(!busy.some(w=>Date.parse(w.start)===start&&Date.parse(w.end)===end))continue;
          const place=typeof e.location==="string"&&/^\s*\d+[^,]+,.{2,}/.test(e.location)?e.location:undefined;
          const known=visits.find(v=>v.start===start&&v.end===end);
          if(known)known.place??=place;
          else visits.push({start,end,place});
        }
      }
    }
    for(const w of busy){
      const start=Date.parse(w.start),end=Date.parse(w.end);
      if(!visits.some(v=>v.start===start&&v.end===end))visits.push({start,end});
    }
    const cache=new Map<string,number|null>();
    const key=Deno.env.get("GOOGLE_ROUTES_API_KEY")||Deno.env.get("GOOGLE_PLACES_SERVER_KEY");
    const gatewayKey=Deno.env.get("LOVABLE_API_KEY");
    const mapsKey=Deno.env.get("GOOGLE_MAPS_API_KEY");
    let denied=false;
    const route=async(origin:string,destination:string)=>{
      const k=JSON.stringify([origin,destination]);
      if(cache.has(k))return cache.get(k)!;
      if(denied||cache.size>=12)return null;
      const authHeaders:Record<string,string>={};
      let endpoint="https://routes.googleapis.com/directions/v2:computeRoutes";
      if(key) authHeaders["X-Goog-Api-Key"]=key;
      else if(gatewayKey&&mapsKey){
        endpoint="https://connector-gateway.lovable.dev/google_maps/routes/directions/v2:computeRoutes";
        authHeaders.Authorization="Bearer "+gatewayKey;
        authHeaders["X-Connection-Api-Key"]=mapsKey;
      } else return null;
      cache.set(k,null);
      try {
        const res=await fetch(endpoint,{
          method:"POST",headers:{"Content-Type":"application/json",...authHeaders,"X-Goog-FieldMask":"routes.duration"},
          body:JSON.stringify({origin:{address:origin},destination:{address:destination},travelMode:"DRIVE",routingPreference:"TRAFFIC_UNAWARE"}),
          signal:AbortSignal.timeout(3000)
        });
        if(res.status===401||res.status===403||res.status===429)denied=true;
        if(!res.ok)return null;
        const duration=(await res.json()).routes?.[0]?.duration;
        if(typeof duration!=="string"||!/^\d+(\.\d+)?s$/.test(duration))return null;
        const minutes=Math.ceil(parseFloat(duration)/60);
        cache.set(k,minutes);
        return minutes;
      } catch {return null;}
    };
    const windows=await db.from("booking_overrides").select("id,kind,minutes,starts_on,ends_on").eq("contractor_id",id).gte("ends_on",from.slice(0,10));
    if(windows.error&&windows.error.code!=="PGRST205")throw windows.error;
    const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"});
    const held=(date:string)=>bookings.data.filter(v=>day.format(Date.parse(v.scheduled_start))===date);
    const policy=(date:string)=>windowRule(windows.data??[],date,held(date).length,t.max_daily_count,rules.data?.max_travel_minutes??null);
    const ranked=await rank(starts.filter((v:number)=>v>now+(t.min_notice_hours??0)*3600000&&v<until),visits,t.duration_minutes,t.buffer_before_minutes??0,t.buffer_after_minutes??0,t.travel_padding_minutes??0,rules.data?.max_travel_minutes??null,[address,city,"Québec, Canada"].join(", "),route,policy);
    if(checkId&&starts.length===1&&ranked.includes(starts[0])){
      const date=day.format(starts[0]),ids=policy(date).ids;
      if(ids.length&&held(date).length){
        const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(address.trim()+"\n"+city.trim()));
        const address_key=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
        await db.from("booking_route_checks").delete().lt("checked_at",new Date(Date.now()-120000).toISOString());
        const receipt=await db.from("booking_route_checks").insert({id:checkId,contractor_id:id,type_id:typeId,
          slot:new Date(starts[0]).toISOString(),owner_id:user.id,address_key,rule_ids:ids,held:held(date).length,
          schedule_key:held(date).map(v=>v.id).sort().join(",")});
        if(receipt.error)throw receipt.error;
      }
    }
    return reply({starts:ranked,exceptionsChecked:true});
  } catch { return reply({unavailable:true},503); }
});
