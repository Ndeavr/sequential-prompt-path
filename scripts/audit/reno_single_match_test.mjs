/** Offline regressions: all provider calls are synthetic; no production rows or messages. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync('supabase/functions/reno-bulles-gateway/index.ts','utf8').replace(/^import .*$/m,'');
function harness(result,fetcher){let handler;const c={Request,Response,Headers,URL,TextEncoder,crypto:webcrypto,AbortSignal,Blob,FormData,Map,Set,Date,JSON,Object,Array,String,Number,Uint8Array,fetch:fetcher,
 Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://backend.invalid':'synthetic'},serve:f=>handler=f},handleRenoBullesTurn:async()=>Response.json(result)};
 vm.runInNewContext(source,c);return async(route,body,auth='Bearer synthetic-user')=>handler(new Request('https://backend.invalid/?route='+route,{method:'POST',headers:{origin:'https://unpro.ca',Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)}));}
const facts={service:'isolation',city:'Laval',surface:'Entretoit',timing:'Cet hiver',confirmedLocation:true};
for(const label of ['Le soir','Matinée','Après-midi','Fin de semaine']){
 const run=harness({reply:'Quel moment vous convient pour le rendez-vous?',choices:[{label,value:label}],facts,ready:false});
 const r=await run('clara-turn',{message:'Cet hiver',history:[],state:{facts:{...facts,timing:null},currentQuestion:'Quand souhaitez-vous réaliser les travaux?'}});assert.equal(r.status,200);const d=await r.json();assert.equal(d.ready,true);assert.deepEqual(d.choices,[]);assert.match(d.reply,/entrepreneur le plus compatible/);
}
{
 const run=harness({reply:'Vos disponibilités?',choices:[],facts:{...facts,timing:null},ready:false});
 const d=await(await run('clara-turn',{message:'Entretoit',history:[],state:{facts:{...facts,timing:null}}})).json();assert.equal(d.ready,false);assert.match(d.reply,/réaliser les travaux/);
}
const leadId='00000000-0000-4000-8000-000000000001';
for(const empty of [false,true]){
 const urls=[];const run=harness(null,async(url,init)=>{urls.push(url);assert.equal(init.headers.Authorization,'Bearer synthetic-user');if(url.includes('/rest/v1/leads'))return Response.json([{id:leadId,lead_type:'contractor'}]);if(url.endsWith('/match-lead'))return Response.json({ok:true,matches:empty?[]:[{id:'low',score:60},{id:'best',score:92},{id:'middle',score:75}]});if(url.includes('/rest/v1/contractors')){assert.match(url,/id=eq.best/);return Response.json([{business_name:'Entreprise Test',slug:'entreprise-test'}]);}throw Error('unexpected');});
 const response=await run('clara-match',{leadId});assert.equal(response.status,200);const d=await response.json();assert.equal(d.match?.score??null,empty?null:92);assert.equal(d.matches,undefined);assert.ok(d.audioTicket.signature);if(empty)assert.match(d.reply,/pas trouvé/);assert.equal(urls.length,empty?2:3);
}
{
 let calls=0;const run=harness(null,async()=>{calls++;return Response.json([]);});assert.equal((await run('clara-match',{leadId},'')).status,401);assert.equal(calls,0);assert.equal((await run('clara-match',{leadId})).status,403);assert.equal(calls,1);
}
{
 const run=harness(null,async url=>url.includes('/leads?')?Response.json([{lead_type:'contractor'}]):new Response('{}',{status:500}));assert.equal((await run('clara-match',{leadId})).status,502);
}
console.log('PASS: qualification without appointment slots, highest real score only, no-match, signed voice, authorization and errors.');
