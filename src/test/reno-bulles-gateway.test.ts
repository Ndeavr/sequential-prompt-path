import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync('supabase/functions/reno-bulles-gateway/index.ts','utf8').replace(/^import .*$/gm,'');
function harness(preview:any=null,turnResult:any=null){let handler:any;let calls=0;
const context={Request,Response,Headers,URL,TextEncoder,crypto:webcrypto,AbortSignal:{timeout:()=>new AbortController().signal},Blob,FormData,Map,Set,Date,JSON,Object,Array,String,Number,Uint8Array,
 fetch:async()=>{calls++;return Response.json(preview);},
 Deno:{env:{get:()=> 'synthetic'},serve:(f:any)=>handler=f},handleRenoBullesTurn:async()=>{calls++;return Response.json(turnResult||{reply:'Est-ce que vous habitez bien à Laval?',choices:[{label:'Oui',value:'Oui'},{label:'Non',value:'Non'}],facts:{city:'Laval',service:'isolation'},ready:false});}};
vm.runInNewContext(source,context);return {run:(route:string,origin='https://unpro.ca',body:any={},authenticated=false)=>handler(new Request('https://example.invalid/functions/v1/reno-bulles-gateway?route='+route,{method:'POST',headers:{origin,'Content-Type':'application/json',...(authenticated?{Authorization:'Bearer synthetic'}:{})},body:JSON.stringify(body)})),calls:()=>calls};}
describe('Réno-Bulles gateway',()=>{
 it('rejects other origins before calling providers',async()=>{const h=harness();expect((await h.run('clara-turn','https://other.invalid')).status).toBe(403);expect(h.calls()).toBe(0);});
 it('keeps canonical conversation and removes redundant city confirmation',async()=>{const h=harness();const r=await h.run('clara-turn','https://unpro.ca',{message:'Laval',history:[],state:{facts:{service:'isolation'}}});expect(r.status).toBe(200);const d=await r.json();expect(d.reply).not.toContain('habitez');expect(d.facts.confirmedLocation).toBe(true);expect(d.audioTicket.signature).toBeTruthy();expect(h.calls()).toBe(1);expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://unpro.ca');});
 it('rejects forged audio tickets and does not invent popularity',async()=>{const h=harness();expect((await h.run('clara-reply-audio','https://unpro.ca',{ticket:{payload:'{}',signature:'fake'}})).status).toBe(403);expect((await h.run('popular-work')).status).toBe(503);});
 it('requires authentication for a read-only candidate preview',async()=>{const h=harness();expect((await h.run('clara-preview','https://unpro.ca',{propertyId:'synthetic',category:'peinture',project_context:{}})).status).toBe(401);expect(h.calls()).toBe(0);});
 it('final question and signed Maude ticket are identical and only server preview can supply it',async()=>{
  const h=harness({ok:true,preview:true,question:'financing',match:null,matches_count:0});
  const r=await h.run('clara-preview','https://unpro.ca',{propertyId:'synthetic',category:'peinture',project_context:{}},true);const d=await r.json();
  expect(r.status).toBe(200);expect(d.choices.map((c:any)=>c.label)).toEqual(['Oui','Pas nécessaire','Peu importe']);expect(JSON.parse(d.audioTicket.payload).text).toBe(d.reply);expect(d.match).toBeNull();expect(h.calls()).toBe(1);
 });
 it('gateway refiner preserves useful qualification questions instead of replacing with search',async()=>{
  const h=harness(null,{reply:'Quelle est l’étendue des travaux de peinture?',choices:['Une pièce','Quelques pièces','Toute la maison'].map(label=>({label,value:label})),facts:{service:'peinture',city:'Laval',timing:'Cet été',surface:'Intérieur'},ready:true});
  const d=await (await h.run('clara-turn','https://unpro.ca',{message:'Intérieur',history:[],state:{facts:{}}})).json();expect(d.choices).toHaveLength(3);expect(JSON.parse(d.audioTicket.payload).text).toBe(d.reply);expect(d.reply).toContain('étendue');expect(d.ready).toBe(false);
 });
 it('empty canonical pool never manufactures a winner',async()=>{const h=harness({ok:true,preview:true,matches:[],matches_count:0});const d=await (await h.run('clara-preview','https://unpro.ca',{propertyId:'synthetic',category:'peinture',project_context:{}},true)).json();expect(d.match).toBeNull();expect(d.question).toBeNull();});
 it('does not replace a contextual condition question with generic material selection',async()=>{
  const reply='La laine existante est-elle humide?';const labels=['Oui','Non','Je ne sais pas'];
  const h=harness(null,{reply,choices:labels.map(label=>({label,value:label})),facts:{service:'isolation',material:'Laine minérale'},ready:false});
  const d=await (await h.run('clara-turn','https://unpro.ca',{message:'Une odeur',history:[],state:{facts:{service:'isolation',material:'Laine minérale'}}})).json();expect(d.reply).toBe(reply);expect(d.choices.map((c:any)=>c.label)).toEqual(labels);expect(JSON.parse(d.audioTicket.payload).text).toBe(reply);
 });
});

it("uses Mathilde for every fixed referral question without speaking arbitrary text", async () => {
  const h = harness();
  for (const lang of ["fr", "en"]) {
    for (const field of ["source", "client_name", "contact", "city_or_postal", "service_requested",
      "project_description", "transfer_reason", "transfer_reason_other", "details", "address",
      "timeline", "declared_agreement_mode", "declared_agreement_date", "attestation"]) {
      const response = await h.run("clara-speech", "https://unpro.ca", {
        key: "referral-" + lang + "-" + field, speaker: "mathilde"
      });
      if(!response.ok) throw Error(field+" "+response.status+" "+await response.text());
      expect(response.headers.get("X-Clara-Voice")).toBe("6DxNjjgC78TfjXZkyocP");
    }
  }
  expect((await h.run("clara-speech", "https://unpro.ca", { key: "referral-fr-unknown" })).status).toBe(400);
  expect(h.calls()).toBe(28);
});
