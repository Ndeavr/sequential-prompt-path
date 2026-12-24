// Prepare a tracked call only after the UNPRO account, owned property and contractor
// have been checked server-side. No lead is sent and no telephone duration is invented.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
export type RenoCallInput={contractor_id:string;property_id:string;intent_id:string};
type Result={status:number;body:Record<string,unknown>};
const fail=(status:number,error:string):Result=>({status,body:{error}});
const key=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export async function prepareRenoCall(sb:SupabaseClient,token:string,input:RenoCallInput):Promise<Result>{
 if(!token)return fail(401,"authentication_required");
 const {data:auth,error:authError}=await sb.auth.getUser(token);
 if(authError||!auth.user?.id)return fail(401,"authentication_required");
 const uid=auth.user.id;
 const [profile,property,contractor]=await Promise.all([
  sb.from("profiles").select("full_name").eq("user_id",uid).maybeSingle(),
  sb.from("properties").select("id,address,city").eq("id",input.property_id).eq("user_id",uid).eq("is_active",true).maybeSingle(),
  sb.from("contractors").select("id,phone,city,service_areas,specialty").eq("id",input.contractor_id).eq("public_status","verified_active").eq("is_published",true).eq("is_discoverable",true).maybeSingle(),
 ]);
 if(profile.error||property.error||contractor.error)return fail(503,"verification_unavailable");
 if(!profile.data?.full_name?.trim()||!property.data?.address?.trim()||!property.data?.city?.trim())return fail(403,"complete_profile_required");
 if(!contractor.data)return fail(404,"contractor_unavailable");
 const served=[contractor.data.city,...(Array.isArray(contractor.data.service_areas)?contractor.data.service_areas:[])];
 if(!served.some(v=>key(v)===key(property.data.city)))return fail(409,"territory_changed");
 const phone=String(contractor.data.phone??"").replace(/[^+0-9]/g,"");
 if(!/^\+?\d{10,15}$/.test(phone))return fail(404,"call_unavailable");
 // Primary key is the caller's intent UUID, not a new event on retry.
 const {error}=await sb.from("leads").insert({
  id:input.intent_id,owner_profile_id:uid,property_id:property.data.id,
  lead_type:"contractor",intent:"reno_bulles_call_intent",city:property.data.city,
  specialty_needed:contractor.data.specialty??null,language:"fr",status:"new",
  matching_status:"manual",assigned_contractor_id:contractor.data.id,
  payload:{source:"reno-bulles",contact_status:"intent_only",follow_up_required:true,call_duration_seconds:null},
 });
 if(error){
  if(error.code!=="23505")return fail(503,"tracking_unavailable");
  const existing=await sb.from("leads").select("id").eq("id",input.intent_id)
   .eq("owner_profile_id",uid).eq("property_id",input.property_id)
   .eq("assigned_contractor_id",input.contractor_id).eq("intent","reno_bulles_call_intent").maybeSingle();
  if(existing.error||!existing.data)return fail(409,"tracking_conflict");
 }
 return {status:200,body:{recorded:true,lead_id:input.intent_id,phone}};
}
