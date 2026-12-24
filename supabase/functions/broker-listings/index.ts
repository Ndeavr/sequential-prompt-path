import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const headers = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store"};
const reply = (data: unknown) => Response.json(data,{headers});
function link(raw: string){
 const u = new URL(raw);
 if(u.protocol !== "https:" || u.username || u.password || raw.length>2048) throw Error();
 return u.href;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS") return new Response(null,{headers});
 try {
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const {action,id,title,city,price,photo,listing,consent}=await req.json();
 const table=()=>db.from("broker_video_listings");
 const bucket=db.storage.from("broker-clips");
 const fields="id,title,city,price,listing,video,published";
 if(action==="public" || action==="mine"){
 let query=table().select(fields+",job").order("created_at",{ascending:false}).limit(60);
 if(action==="public") {
   if(id) query=query.eq("id",id);
   query=query.eq("published",true).gt("created_at",new Date(Date.now()-90*86400000).toISOString());
 } else {
 const {data:{user}}=await db.auth.getUser((req.headers.get("Authorization")||"").replace(/^Bearer /,""));
 if(!user) throw Error();
 query=query.eq("owner_id",user.id);
 }
 const {data}=await query.throwOnError();
 return reply(await Promise.all((data??[]).map(async ({job,video,...row})=>({
 ...row,pending:!!job&&!video,video:video?(await bucket.createSignedUrl(video,3600)).data?.signedUrl:null
 }))));
 }
 const {data:{user}}=await db.auth.getUser((req.headers.get("Authorization")||"").replace(/^Bearer /,""));
 if(!user) throw Error();
 const owner=user.id;
 const owned=()=>table().select("*").eq("owner_id",owner).eq("id",id).single().throwOnError();
 if(action==="withdraw"){
 await table().update({published:false}).eq("id",id).eq("owner_id",owner).select("id").single().throwOnError();
 return reply({ok:true});
 }
 await db.from("broker_profiles").select("id").eq("profile_id",owner).not("license_number","is",null).single().throwOnError();
 if(action==="save" && consent===true){
 await table().insert({title:title.trim(),city:city.trim(),price,listing:link(listing),photo:link(photo),owner_id:owner}).throwOnError();
 return reply({ok:true});
 }
 const {data:row}=await owned();
 if(action==="publish" && row.video && consent===true){
 if(Date.now()-Date.parse(row.created_at)>90*86400000) return reply({error:"expired"});
 await table().update({published:true}).eq("id",id).eq("owner_id",owner).throwOnError();
 return reply({ok:true});
 }
 const key=Deno.env.get("MIRINO_API_KEY");
 if(!key) return reply({error:"disabled"});
 const auth={Authorization:"Bearer "+key};
 const api="https://mirino.ai/api/v1/jobs";
 if(action==="generate" && !row.job && consent===true){
 const {data:allowed}=await db.rpc("reserve_listing_video",{p_owner:owner,p_id:id}).throwOnError();
 if(!allowed) return reply({error:"credit"});
 const res=await fetch(api,{method:"POST",headers:{...auth,"Content-Type":"application/json","Idempotency-Key":id},
 body:JSON.stringify({type:"image_to_video",image_url:row.photo,duration_s:5,audio:false,prompt:"Slow camera push in. Preserve all architecture, furniture, lighting and defects. No additions."})});
 if(!res.ok) return reply({error:"review"});
 const job=await res.json();
 if(!job.id) throw Error();
 await table().update({job:job.id}).eq("id",id).eq("owner_id",owner).throwOnError();
 return reply({ok:true});
 }
 if(action==="check" && row.job && !row.video){
 if(row.job.startsWith("reserved-")) return reply({error:"review"});
 const res=await fetch(api+"/"+encodeURIComponent(row.job),{headers:auth});
 if(!res.ok) throw Error();
 const job=await res.json();
 if(job.status==="failed") return reply({error:"review"});
 if(job.status!=="completed") return reply({error:"pending"});
 const url=link(job.outputs.find((o:{content_type:string})=>o.content_type==="video/mp4").url);
 const clip=await fetch(url,{redirect:"error"});
 if(!clip.ok || !clip.body || !clip.headers.get("content-type")?.startsWith("video/mp4")) throw Error();
 const path=owner+"/"+id+".mp4";
 const {error}=await bucket.upload(path,clip.body,{contentType:"video/mp4",upsert:true,duplex:"half"});
 if(error) throw error;
 await table().update({video:path}).eq("id",id).eq("owner_id",owner).throwOnError();
 return reply({ok:true});
 }
 throw Error();
 } catch {return reply({error:"request"});}
});
