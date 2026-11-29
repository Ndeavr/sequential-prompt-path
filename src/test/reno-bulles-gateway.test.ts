import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync('supabase/functions/reno-bulles-gateway/index.ts','utf8').replace(/^import .*$/m,'');
function harness(){let handler:any;let calls=0;
const context={Request,Response,Headers,URL,TextEncoder,crypto:webcrypto,AbortSignal,Blob,FormData,Map,Set,Date,JSON,Object,Array,String,Number,Uint8Array,
 Deno:{env:{get:()=> 'synthetic'},serve:(f:any)=>handler=f},handleRenoBullesTurn:async()=>{calls++;return Response.json({reply:'Est-ce que vous habitez bien à Laval?',choices:[{label:'Oui',value:'Oui'},{label:'Non',value:'Non'}],facts:{city:'Laval',service:'isolation'},ready:false});}};
vm.runInNewContext(source,context);return {run:(route:string,origin='https://unpro.ca',body:any={})=>handler(new Request('https://example.invalid/functions/v1/reno-bulles-gateway?route='+route,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})),calls:()=>calls};}
describe('Réno-Bulles gateway',()=>{
 it('rejects other origins before calling providers',async()=>{const h=harness();expect((await h.run('clara-turn','https://other.invalid')).status).toBe(403);expect(h.calls()).toBe(0);});
 it('keeps canonical conversation and removes redundant city confirmation',async()=>{const h=harness();const r=await h.run('clara-turn','https://unpro.ca',{message:'Laval',history:[],state:{facts:{service:'isolation'}}});expect(r.status).toBe(200);const d=await r.json();expect(d.reply).not.toContain('habitez');expect(d.facts.confirmedLocation).toBe(true);expect(d.audioTicket.signature).toBeTruthy();expect(h.calls()).toBe(1);expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://unpro.ca');});
 it('rejects forged audio tickets and does not invent popularity',async()=>{const h=harness();expect((await h.run('clara-reply-audio','https://unpro.ca',{ticket:{payload:'{}',signature:'fake'}})).status).toBe(403);expect((await h.run('popular-work')).status).toBe(503);});
});
