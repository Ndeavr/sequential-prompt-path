import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { EncryptJWT, jwtDecrypt } from "npm:jose@5.10.0";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Cache-Control": "no-store",
};
const json = (data: unknown) => Response.json(data, { headers });
const env = (name: string) => Deno.env.get(name);
type Photo = { internal: boolean; uris: {type: string; uri: string}[]; id: string };
function mediaUrl(url: string) {
  const u = new URL(url);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".companycam.com") || u.port || u.username || u.password) throw Error();
  return u.href;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, {headers});
  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const db = createClient(env("SUPABASE_URL")!, env("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } }
    });
    const {data:{user}} = await db.auth.getUser(authorization.replace(/^Bearer /,""));
    if (!user) throw Error();
    const {action,job,ticket,code,project,page=1} = await req.json();
    const {data:jobs,error} = await db.rpc("jobsite_photos",{operation:"jobs"});
    if (error || !jobs?.some((x:{id:string})=>x.id===job)) throw Error();
    const client_id=env("COMPANYCAM_CLIENT_ID"), client_secret=env("COMPANYCAM_CLIENT_SECRET");
    const redirect_uri=env("COMPANYCAM_REDIRECT_URI");
    if (!client_id || !client_secret || !redirect_uri) return json({error:"disabled"});
    const key = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("unpro/cc-session/"+client_secret)));
    const seal = (kind:string,value:string) => new EncryptJWT({kind,value,job})
      .setProtectedHeader({alg:"dir",enc:"A256GCM"}).setSubject(user.id)
      .setExpirationTime("15m").encrypt(key);
    if (action==="start") {
      const state = crypto.randomUUID();
      const params=new URLSearchParams({client_id,redirect_uri,state,response_type:"code",scope:"read"});
      return json({url:"https://app.companycam.com/oauth/authorize?"+params,state});
    }
    if (action==="exchange" && typeof code==="string") {
      const response=await fetch("https://app.companycam.com/oauth/token",{
        method:"POST",redirect:"error",body:new URLSearchParams({client_id,client_secret,redirect_uri,code,grant_type:"authorization_code"})
      });
      if (!response.ok) throw Error();
      const token=(await response.json()).access_token;
      if (!token) throw Error();
      return json({session:await seal("session",token)});
    }
    const {payload}=await jwtDecrypt(ticket,key,{subject:user.id});
    if (payload.job!==job || typeof payload.value!=="string") throw Error();
    if (action==="image" && payload.kind==="photo") {
      const r=await fetch(mediaUrl(payload.value),{redirect:"error",signal:AbortSignal.timeout(15000)});
      const mime=r.headers.get("content-type")?.split(";")[0] ?? "";
      if (!r.ok || !["image/jpeg","image/png","image/webp"].includes(mime) || !r.body) throw Error();
      let size=0;
      const body=r.body.pipeThrough(new TransformStream({
        transform(chunk,controller){
          size+=chunk.length;
          if(size>10485760) throw Error();
          controller.enqueue(chunk);
        }
      }));
      return new Response(body,{headers:{...headers,"Content-Type":"application/octet-stream"}});
    }
    if(payload.kind!=="session" || !Number.isInteger(page) || page<1 || page>1000) throw Error();
    const path=action==="projects" ? "projects" :
      action==="photos" && /^[0-9]+$/.test(project) ? "projects/"+project+"/photos" : null;
    if(!path) throw Error();
    const res=await fetch("https://api.companycam.com/v2/"+path+"?page="+page+"&per_page=24",{
      headers:{Authorization:"Bearer "+payload.value},redirect:"error"
    });
    if(!res.ok) throw Error();
    const rows=await res.json();
    if(action==="projects") return json({more:rows.length===24,items:rows.map((r:{id:string;name:string})=>({id:String(r.id),name:r.name}))});
    const items=await Promise.all(rows.filter((r:Photo)=>r.internal===false).map(async (r:Photo)=>{
      const get=(type:string)=>r.uris.find(u=>u.type===type)?.uri;
      const photo=get("web") || get("original"), thumb=get("thumbnail");
      if(!photo || !thumb) return null;
      return {id:String(r.id),thumb:mediaUrl(thumb),ticket:await seal("photo",mediaUrl(photo))};
    }));
    return json({more:rows.length===24,items:items.filter(Boolean)});
  } catch { return json({error:"unavailable"}); }
});
