// Public reputation preview. No external search until explicitly enabled and free quota verified.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { summarizeReviews } from "../_shared/reputationSample.ts";
import { assessClara } from "../_shared/reputationRegulatory.ts";
const allowedOrigins = new Set(["https://unpro.ca","https://www.unpro.ca"]);
const encode = new TextEncoder();
const idPattern = /^0x[0-9a-f]+:0x[0-9a-f]+$/i;
const key = Deno.env.get("SERPAPI_API_KEY") || "";
const hmac = async (s:string) => {
  const k=await crypto.subtle.importKey("raw",encode.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",k,encode.encode(s)))).map(b=>b.toString(16).padStart(2,"0")).join("");
};
const tokenFor = async (id:string) => {
  const body=id+"."+Math.floor(Date.now()/1000);
  return body+"."+await hmac(body);
};
async function tokenId(token:unknown) {
  if(typeof token!=="string"||token.length>150) return null;
  const [id,stamp,signature,...rest]=token.split(".");
  const age=Math.floor(Date.now()/1000)-Number(stamp);
  if(rest.length||!idPattern.test(id)||!/^\d{10}$/.test(stamp)||age<0||age>600||!/^[a-f0-9]{64}$/.test(signature)) return null;
  const expected=await hmac(id+"."+stamp);
  let mismatch=0;for(let i=0;i<64;i++) mismatch|=expected.charCodeAt(i)^signature.charCodeAt(i);
  return mismatch===0?id:null;
}
async function provider(path:"account.json"|"search.json",params:Record<string,string>) {
  const url=new URL("https://serpapi.com/"+path);
  for(const [k,v] of Object.entries({...params,api_key:key})) url.searchParams.set(k,v);
  const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(18000)});
  if(!r.ok) throw new Error("provider_unavailable");
  const x=await r.json();
  if(!x||typeof x!=="object"||x.error) throw new Error("provider_unavailable");
  return x;
}
async function freeOnly() {
  const a=await provider("account.json",{});
  return a.plan_id==="free"&&a.plan_monthly_price===0&&a.extra_credits===0&&Number.isInteger(a.plan_searches_left)
    &&Number.isInteger(a.searches_per_month)&&a.plan_searches_left===a.total_searches_left
    &&a.plan_searches_left>=5&&a.plan_searches_left<=a.searches_per_month;
}
Deno.serve(async req=>{
  const origin=req.headers.get("origin")||"";
  const headers={"Access-Control-Allow-Origin":allowedOrigins.has(origin)?origin:"null","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
  const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(!allowedOrigins.has(origin)) return json({error:"origin"},403);
  if(req.method==="OPTIONS") return new Response(null,{headers,status:204});
  if(req.method!=="POST") return json({error:"method"},405);
  try {
    const raw=await req.text();if(raw.length>1200) return json({error:"invalid"},400);
    const body=JSON.parse(raw);
    if(!body||typeof body!=="object"||Array.isArray(body)) return json({error:"invalid"},400);
    const isSearch=body.action==="search";
    const isCase=body.action==="case";
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
    // Search preview is public. Detailed reports require a real authenticated
    // user, validated by Supabase Auth before any provider call.
    if(!isSearch){
      const bearer=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
      if(!bearer) return json({error:"login_required"},401);
      const {data:auth,error:authError}=await db.auth.getUser(bearer);
      if(authError||!auth.user||auth.user.is_anonymous) return json({error:"login_required"},401);
    }
    if(isCase){
      if(body.slug!=="solution-isolation") return json({error:"invalid"},400);
      // Independently published documents; no merchant-search tool data or personal details.
      return json({updated:"2026-12-28",status:"incomplete",aliases:{source:"https://opengovca.com/quebec-business/1175426817",neq:"1175426817",names:[{name:"Solution Calfeutrage Écoénergétique inc.",status:"former",from:"2020-05-15",until:"2021-08-09"},{name:"Le Groupe Solution",status:"former",from:"2020-10-20",until:"2021-08-09"},{name:"Solution HVAC",status:"former",from:"2020-10-20",until:"2021-08-09"},{name:"Solution Isolation",status:"listed",from:"2020-10-20"},{name:"Solution Énergie",status:"former",from:"2020-11-26",until:"2021-08-09"},{name:"Solution Thermopompe",status:"former",from:"2020-11-26",until:"2021-08-09"},{name:"Solution Chauffage",status:"former",from:"2020-12-01",until:"2021-08-09"},{name:"Solution Calfeutrage et Isolation inc.",status:"listed",from:"2021-08-09"},{name:"Groupe Solution Plus Construction",status:"listed",from:"2022-06-10"},{name:"Grenier Solution / Attic Solutions",status:"listed",from:"2025-06-26"}]},sources:[
        {date:"2025-03-06",url:"https://cdn.opc.gouv.qc.ca/media/documents/a-propos/AccesInformation/2025/344002443_Decision.pdf",identifier:"9403-3453 Québec inc.",fr:"Réponse d’accès au dossier de cette entité distincte.",en:"Access response concerning this distinct entity."},
        {date:"2025-09-04",url:"https://cdn.opc.gouv.qc.ca/media/documents/a-propos/AccesInformation/2025/344002650_Decision.pdf",identifier:"NEQ 1175426817",fr:"Réponse d’accès concernant cette entité. Les plaintes ne constituent pas des manquements établis.",en:"Access response concerning this entity. Complaints are not established violations."},
        {date:"2026-05-26",url:"https://www.lemanic.ca/2026/05/26/lentreprise-atmosphair-se-defend-davoir-des-pratiques-trompeuses/",identifier:"Solution Calfeutrage et Isolation inc.",fr:"La presse rapporte une suspension de 42 jours. Décision RBQ originale et dates propres à l’entreprise à confirmer.",en:"Press reports a 42-day suspension. Original RBQ decision and company-specific dates remain unconfirmed."},
        {date:"2026-10-23",url:"https://www.opc.gouv.qc.ca/actualite/communiques/article/non-renouvellement-solution-calfeutrage-isolation-inc",identifier:"Identité à rapprocher / Identity to reconcile",fr:"Communiqué annonçant un refus de renouvellement du permis de commerçant itinérant; discordance des identifiants à résoudre et suites à vérifier.",en:"Announcement of refusal to renew an itinerant merchant permit; identifier discrepancy and subsequent outcome remain to be checked."}
      ]});
    }
    // Explicit release only after provider terms, runtime secret and free quota validation.
    if(Deno.env.get("REPUTATION_SERPAPI_ENABLED")!=="true"||!key) return json({error:"unavailable"},503);
    const query=typeof body.query==="string"?body.query.trim():"";
    const id=body.action==="review"?await tokenId(body.token):null;
    if(isSearch?(!/^[\p{L}\p{N} .,'’&()/-]{3,120}$/u.test(query)):!id) return json({error:"invalid"},400);
    const ip=(req.headers.get("x-forwarded-for")||"").split(",")[0].trim().slice(0,128);
    if(!ip) return json({error:"unavailable"},503);
    const ipHash=await hmac("reputation-ip:"+ip);
    const {data,error}=await db.rpc("reserve_address_lookup",{p_keys:["reputation:global","reputation:"+ipHash],p_limits:[10,4],p_window_seconds:600});
    if(error||!data?.allowed) return json({error:"limit"},429);
    if(!await freeOnly()) return json({error:"quota"},429);
    if(isSearch){
      const d=await provider("search.json",{engine:"google_maps",type:"search",q:query,hl:"fr"});
      const items=Array.isArray(d.local_results)?d.local_results:[];
      if(d.place_results&&typeof d.place_results==="object") items.unshift(d.place_results);
      const unique=new Set<string>();
      const results=[];
      for(const x of items.slice(0,15)){
        if(!x||typeof x.title!=="string"||typeof x.data_id!=="string"||!idPattern.test(x.data_id)||unique.has(x.data_id)) continue;
        unique.add(x.data_id);
        results.push({name:x.title.slice(0,160),address:typeof x.address==="string"?x.address.slice(0,220):"",rating:typeof x.rating==="number"&&x.rating>=1&&x.rating<=5?x.rating:null,total:typeof x.reviews==="number"&&Number.isInteger(x.reviews)&&x.reviews>=0?x.reviews:null,source:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(x.title+" "+(x.address||"")),token:await tokenFor(x.data_id)});
        if(results.length===5) break;
      }
      return json({results});
    }
    const d=await provider("search.json",{engine:"google_maps_reviews",data_id:id!,hl:"fr"});
    const summary=summarizeReviews(d.reviews);
    // Google data_id identifies a listing, not a legal entity. No authorized regulatory
    // evidence connector is configured: do not assign compliance or score from reviews.
    const clara=assessClara(null,[],null);
    return json({summary,clara,observedAt:new Date().toISOString()});
  }catch {return json({error:"unavailable"},503);}
});
