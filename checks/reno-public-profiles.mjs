/** DOM/data integration using the shipped static scripts and synthetic public projections. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import ts from 'typescript';

const html=fs.readFileSync('public/reno-bulles/index.html','utf8');
const api=fs.readFileSync('public/reno-bulles/unpro-api.js','utf8');
const orbit=fs.readFileSync('public/reno-bulles/orbit.js','utf8');
const engine=fs.readFileSync('public/reno-bulles/clara-engine.js','utf8');
const canonicalGates={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('supabase/functions/match-lead/gates.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,canonicalGates);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const flush=async()=>{for(let i=0;i<5;i++)await tick();};

function projection(id,slug,{name='Entreprise synthétique',status='published_pending_verification',areas=['Laval'],services=['Peinture intérieure'],serviceCategory='peinture',...overrides}={}){
 return {
  contractor:{id,slug,business_name:name,specialty:'Peinture intérieure',is_published:true,is_discoverable:true,public_status:status,...overrides},
  public_page:{is_published:true,slug},
  service_areas:areas.map(city_name=>({city_name})),
  // The canonical RPC already filters active services; is_active is not projected.
  services:services.map(service_name_fr=>({category:serviceCategory,service_name_fr})),
 };
}
const interior=projection('10000000-0000-4000-8000-000000000001','synthetic-interior',{name:'Entreprise intérieure test'});
const both=projection('10000000-0000-4000-8000-000000000002','synthetic-both',{name:'Entreprise polyvalente test',status:'verified_active',services:['Peinture intérieure','Peinture extérieure']});
const distant=projection('10000000-0000-4000-8000-000000000003','synthetic-distant',{name:'Entreprise éloignée test',areas:['Lavaltrie']});
const row=data=>({id:data.contractor.id,slug:data.contractor.slug,is_published:true});

function harness({profiles=[interior,both,distant],rows=profiles.map(row),fetchOverride,fakeTimers=false}={}){
 const dom=new JSDOM(html,{url:'https://unpro.test/reno-bulles',runScripts:'outside-only'});
 const w=dom.window,ctx=dom.getInternalVMContext();const requests=[],navigation=[];
 const timers=new Map();let timerId=0;
 if(fakeTimers){
  w.setTimeout=(callback,delay,...args)=>{const id=++timerId;timers.set(id,{callback,delay,args});return id;};
  w.clearTimeout=id=>timers.delete(id);
 }
 const get=id=>w.document.getElementById(id);
 const trades=['Isolation','Toiture','Plomberie','Peinture','Thermopompe','Clôtures','Abris d’auto'].map(name=>[name]);
 trades.forEach(([name],i)=>get('service').add(new w.Option(name,String(i))));get('service').value='3';
 const reply=value=>({ok:true,json:async()=>value});
 const normal=async(url,options)=>{
  if(url.pathname.endsWith('/contractor_public_pages'))return reply(rows);
  if(url.pathname.endsWith('/rpc/get_contractor_public_profile'))return reply(profiles.find(p=>p.contractor.slug===JSON.parse(options.body)._slug)||null);
  throw Error('Unexpected endpoint: '+url.pathname);
 };
 Object.assign(w,{
  Headers,AbortController,
  fetch:async(input,options={})=>{
   const url=new URL(String(input));requests.push({url,options});
   if(url.pathname==='/rest/v1/contractors')throw Error('Private contractor SELECT is forbidden');
   return fetchOverride?fetchOverride(url,options,normal):normal(url,options);
  },
  get,trades,service:get('service'),home:null,filters:get('filters'),reduced:{matches:true},
  normalize:value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),
  dialogue:{history:[],facts:{service:'peinture',city:'Laval',paintingLocation:'Intérieur'},reply:'Quel est votre projet?',choices:[],ready:false},
  paintDialogue(){},dispatchClaraAnswer(){},stopVoiceCapture(){},dockCurrent(){},chooseBubble(){throw Error('Legacy prototype must not be selected');},
  turnVersion:0,turnController:null,beginRenoBooking:slug=>navigation.push('booking-gate:'+slug),beginRenoCall:slug=>navigation.push('call-gate:'+slug),
  __location:{href:'https://unpro.test/reno-bulles',origin:'https://unpro.test',assign:value=>navigation.push(value)},
 });
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLElement.prototype.animate=function(){return {finished:Promise.resolve()};};
 get('previousQuestion').onclick=()=>{};
 // Inject only navigation, which jsdom does not implement; both source files run unchanged.
 const run=source=>vm.runInContext(`(function(location){\n${source}\n})(window.__location);`,ctx);
 run(api);
 return {w,get,requests,navigation,timers,runTimer(id){const timer=timers.get(id);assert.ok(timer,'Expected a pending timer');timers.delete(id);timer.callback(...timer.args);},close:()=>w.close(),start:()=>run(orbit),names:()=>[...w.document.querySelectorAll('#orbitCandidates .satellite:not(.orbit-pop) strong')].map(n=>n.textContent),paint:()=>w.paintDialogue()};
}

// An actual answer click stays in its slot and submits exactly once.
{
 const h=harness();try{
  const calls=[];h.w.dialogue.reply='Dans quel état sont les surfaces?';
  h.w.dialogue.choices=[{label:'Surfaces en bon état',value:'Surfaces en bon état'}];
  h.w.dialogueUndo=[];h.w.bubbleView='search';h.w.selectionTone=()=>{};h.w.runClaraTurn=value=>calls.push(value);
  h.w.eval(engine.slice(engine.indexOf('function paintDialogue()'),engine.indexOf('function stopVoiceCapture()')));
  h.w.paintDialogue();
  const button=h.get('answers').querySelector('button');
  button.click();
  assert.deepEqual(calls,['Surfaces en bon état']);
  assert.equal(h.get('answers').classList.contains('is-selecting'),true);
  assert.equal(button.style.getPropertyValue('--gather-x'),'');
 }finally{h.close();}
}

// Regression for live SQLSTATE 42501: the security-invoker view rejects anon
// because private contractors SELECT is intentionally forbidden. The existing
// RLS-protected published-page index succeeds without changing those grants.
{
 const h=harness({fetchOverride:async(url,options,normal)=>{
  if(url.pathname.endsWith('/v_contractor_full_public'))return {ok:false,status:401,json:async()=>({code:'42501',message:'permission denied for table contractors'})};
  return normal(url,options);
 }});try{
  h.w.localStorage.setItem('sb-synthetic-auth-token',JSON.stringify({access_token:'private-synthetic-user'}));
  const profiles=await h.w.loadRenoPublicProfiles('Peinture',new AbortController().signal);
  assert.equal(profiles.length,3);assert.deepEqual(Array.from(profiles[0].services),['peinture Peinture intérieure']);
  assert.equal(profiles[0].publicStatus,'published_pending_verification');assert.equal(profiles[0].score,undefined);
  assert.equal(h.requests[0].url.pathname,'/rest/v1/contractor_public_pages');
  assert.equal(h.requests[0].url.searchParams.get('select'),'id:contractor_id,slug,is_published');
  assert.equal(h.requests[0].url.searchParams.get('is_published'),'eq.true');
  assert.equal(h.requests[0].url.searchParams.get('limit'),'100');
  assert.equal(h.requests[0].url.searchParams.get('specialty'),null,'The safe index has no specialty column');
  for(const {url,options} of h.requests){
   assert.ok(['/rest/v1/contractor_public_pages','/rest/v1/rpc/get_contractor_public_profile'].includes(url.pathname));
   assert.equal(options.cache,'no-store');assert.equal(options.headers.get('Authorization'),'Bearer '+options.headers.get('apikey'));
   assert.notEqual(options.headers.get('Authorization'),'Bearer private-synthetic-user');
  }
 }finally{h.close();}
}

// With an unfiltered public index, earlier unrelated profiles must not displace a
// requested trade after row 24. Match both specialty and declared service fields.
{
 const roofs=Array.from({length:25},(_,i)=>projection('60000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),'synthetic-roof-'+(i+1),{
  name:'Entreprise toiture synthétique '+(i+1),specialty:'Toiture',serviceCategory:'toiture',services:['Roof repair'],
 }));
 const serviceOnly=projection('60000000-0000-4000-8000-000000000026','synthetic-service-only',{
  name:'Entreprise multiservice synthétique',specialty:'Entretien résidentiel',services:['Interior painting'],
 });
 const h=harness({profiles:[...roofs,interior,serviceOnly]});try{
  const painters=await h.w.loadRenoPublicProfiles('Peinture',new AbortController().signal);
  assert.deepEqual(Array.from(painters,p=>p.slug),['synthetic-interior','synthetic-service-only']);
  const roofers=await h.w.loadRenoPublicProfiles('Toiture',new AbortController().signal);
  assert.equal(roofers.length,25);assert.ok(Array.from(roofers).every(p=>p.trade==='Toiture'));
  const all=await h.w.loadRenoPublicProfiles('',new AbortController().signal);assert.equal(all.length,27);
 }finally{h.close();}
}

// The index and hydration remain bounded even if a transport ignores its limit.
{
 const profiles=Array.from({length:101},(_,i)=>projection('70000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),'synthetic-bounded-'+(i+1)));
 let inFlight=0,peak=0;
 const h=harness({profiles,fetchOverride:async(url,options,normal)=>{
  if(!url.pathname.endsWith('/rpc/get_contractor_public_profile'))return normal(url,options);
  peak=Math.max(peak,++inFlight);
  try{await tick();return await normal(url,options);}finally{inFlight--;}
 }});try{
  const visible=await h.w.loadRenoPublicProfiles('Peinture',new AbortController().signal);
  assert.equal(visible.length,100);assert.equal(peak,4);assert.equal(inFlight,0);
  assert.equal(h.requests.filter(r=>r.url.pathname.endsWith('/rpc/get_contractor_public_profile')).length,100);
 }finally{h.close();}
}

// Publication can change between listing and hydration. Non-discoverable rows stay out.
{
 const hidden=projection('20000000-0000-4000-8000-000000000001','synthetic-hidden',{is_discoverable:false});
 const unpublished=projection('20000000-0000-4000-8000-000000000002','synthetic-unpublished',{is_published:false});
 const pageHidden=projection('20000000-0000-4000-8000-000000000003','synthetic-page-hidden');pageHidden.public_page.is_published=false;
 const suspended=projection('20000000-0000-4000-8000-000000000004','synthetic-suspended',{status:'suspended'});
 const unknown=projection('20000000-0000-4000-8000-000000000005','synthetic-unknown',{is_discoverable:null});
 const profiles=[interior,both,hidden,unpublished,pageHidden,suspended,unknown];
 const h=harness({profiles,rows:[...profiles.map(row),row(interior),{...row(interior),id:'bad-slug',slug:'../private'}]});try{
  const visible=await h.w.loadRenoPublicProfiles('Peinture',new AbortController().signal);
  assert.deepEqual(Array.from(visible,p=>p.slug),['synthetic-interior','synthetic-both']);
  assert.equal(h.requests.filter(r=>r.url.pathname.endsWith('/rpc/get_contractor_public_profile')&&JSON.parse(r.options.body)._slug==='synthetic-interior').length,1);
 }finally{h.close();}
}

// Changing the trade aborts the old load; even a late completed response cannot replace it.
{
 let resolveOld,indexReads=0;
 const roof=projection('40000000-0000-4000-8000-000000000001','synthetic-roof',{name:'Entreprise toiture test',specialty:'Toiture',serviceCategory:'toiture',services:['Réfection de toiture']});
 const h=harness({profiles:[interior,roof],fetchOverride:async(url,options,normal)=>{
  if(url.pathname.endsWith('/contractor_public_pages')){
   if(++indexReads===1)return new Promise(resolve=>{resolveOld=()=>resolve({ok:true,json:async()=>[row(interior)]});});
   return {ok:true,json:async()=>[row(interior),row(roof)]};
  }
  return normal(url,options);
 }});try{
  h.start();await tick();assert.equal(typeof resolveOld,'function');const oldSignal=h.requests[0].options.signal;
  h.w.service.value='1';h.w.dialogue.facts.service='toiture';h.paint();await flush();
  assert.equal(oldSignal.aborted,true);assert.deepEqual(h.names(),['Entreprise toiture test']);
  resolveOld();await flush();assert.deepEqual(h.names(),['Entreprise toiture test']);
 }finally{h.close();}
}

// Feed → actual orbit DOM: real profile, exact territory, honest status, no demo in normal mode.
{
 const h=harness();try{
  h.start();await flush();
  assert.deepEqual(h.names(),['Entreprise intérieure test','Entreprise polyvalente test']);
  assert.equal(h.get('orbitCandidates').querySelector('[data-id="'+interior.contractor.id+'"] .satellite-badge').textContent,'Vérification en cours');
  assert.doesNotMatch(h.get('orbitCandidates').textContent,/Démo|Peinture Alba/);
  assert.doesNotMatch(h.w.document.querySelector('.orbit-caption').textContent,/fictive/);
  h.get('orbitCandidates').querySelector('button').click();assert.deepEqual(h.navigation,['/entrepreneur/synthetic-interior']);
  h.w.dialogue.facts.paintingLocation='Extérieur';h.paint();
  assert.deepEqual(h.names(),['Entreprise polyvalente test'],'An interior-only profile must not remain for an exterior project');
  h.w.dialogue.facts.city='LAVALTRIE';h.w.dialogue.facts.paintingLocation='Intérieur';h.paint();
  assert.deepEqual(h.names(),['Entreprise éloignée test']);
 }finally{h.close();}
}

// Declared regional coverage must stay identical to the existing server allowlist.
{
 const declaration=orbit.match(/const RIVE_SUD_CITIES\s*=\s*new Set\((\[[\s\S]*?\])\)/);
 assert.ok(declaration,'The static regional declaration must remain parity-tested');
 const publicRegion=vm.runInNewContext(declaration[1]);
 assert.deepEqual(Array.from(publicRegion).sort(),Array.from(canonicalGates.exports.RIVE_SUD_CITIES).sort());
 const regional=projection('50000000-0000-4000-8000-000000000001','synthetic-south-shore',{name:'Entreprise régionale test',areas:['Rive-Sud']});
 const h=harness({profiles:[regional]});try{
  h.start();await flush();
  const targets=[...canonicalGates.exports.RIVE_SUD_CITIES,'Longueuil','Brossard','Saint Lambert','Châteauguay','Léry','Laval','Lavaltrie','Montréal','Drummondville'];
  for(const city of targets){
   h.w.dialogue.facts.city=city;h.paint();
   const covered=canonicalGates.exports.servesCityGate(['Rive-Sud'],city);
   assert.deepEqual(h.names(),covered?['Entreprise régionale test']:[],`Public regional discovery must agree with the server for ${city}`);
  }
  h.w.dialogue.facts.city='Brossard';h.paint();
  assert.equal(h.get('orbitCandidates').querySelector('.satellite-badge').textContent,'Vérification en cours');
  assert.equal(h.get('orbitResult').hidden,true);assert.doesNotMatch(h.get('orbitCandidates').textContent,/\/ 100/);
  h.w.dialogue.facts.paintingLocation='Extérieur';h.paint();assert.deepEqual(h.names(),[],'Regional discovery must not broaden the declared painting service');
 }finally{h.close();}
}

// A specialty-only interior profile still cannot satisfy an exterior request.
{
 const p=projection('30000000-0000-4000-8000-000000000001','synthetic-specialty-only',{services:[]});
 const h=harness({profiles:[p]});try{
  h.w.dialogue.facts.paintingLocation='Extérieur';h.start();await flush();
  assert.deepEqual(h.names(),[]);
 }finally{h.close();}
}

// Only a confirmed match expands, uses the exact public logo, and links the owned
// property to the existing booking route. No candidate may acquire these actions.
{
 const matchProfile=projection('10000000-0000-4000-8000-000000000009','synthetic-winner',{
  name:'Entreprise retenue test',status:'verified_active',logo_url:'https://assets.example/logo.svg',
 });
 const h=harness({profiles:[interior,both,matchProfile]});try{
  assert.equal(h.w.document.body.classList.contains('orbit-boot'),true);
  h.start();await flush();
  assert.equal(h.w.document.body.classList.contains('orbit-boot'),false);
  assert.equal(h.get('claraUniverse').dataset.matched,'false');
  assert.equal(h.get('orbitCandidates').querySelector('.recommended-pro'),null);
  h.w.dialogue.ready=true;
  h.w.dialogue.reply='Je vous recommande Entreprise retenue test.';
  h.w.home={confirmedLocation:true,propertyId:'00000000-0000-4000-8000-000000000001'};
  h.w.renoRecommendation={status:'matched',match:{id:matchProfile.contractor.id,name:matchProfile.contractor.business_name,slug:matchProfile.contractor.slug,score:91}};h.paint();await flush();
  assert.deepEqual(h.names(),['Entreprise retenue test']);
  assert.equal(h.get('claraUniverse').dataset.matched,'true');
  const prominent=h.get('orbitCandidates').querySelector('.recommended-pro');
  assert.equal(prominent.querySelector('.satellite-logo').src,'https://assets.example/logo.svg');
  assert.equal(prominent.querySelector('.recommendation-next').textContent,'→');
  assert.doesNotMatch(prominent.textContent,/Fiche UNPRO/);
  assert.match(h.get('orbitResult').textContent,/91 \/ 100/);
  h.get('orbitResult').querySelector('.result-profile').click();prominent.click();h.get('orbitResult').querySelector('.result-call').click();
  assert.deepEqual(h.navigation,['/entrepreneur/synthetic-winner','booking-gate:synthetic-winner','call-gate:synthetic-winner']);
  assert.equal(await h.w.loadRenoMatchLogo({id:'wrong-synthetic-id',slug:'synthetic-winner'},new AbortController().signal),null);
  h.w.renoRecommendation={status:'empty',match:null};h.paint();assert.deepEqual(h.names(),[]);assert.equal(h.get('orbitResult').hidden,true);
  assert.equal(h.get('claraUniverse').dataset.matched,'false');
  h.w.renoRecommendation={status:'address'};h.paint();assert.equal(h.get('orbitResult').hidden,true);assert.equal(h.get('orbitResult').querySelectorAll('button').length,0);assert.doesNotMatch(h.get('orbitCandidates').textContent,/\/ 100/);
 }finally{h.close();}
}

// A failed public read is visible and retryable without falling back to fake companies.
{
 let fail=true;const h=harness({fakeTimers:true,fetchOverride:async(url,options,normal)=>{
  if(fail&&url.pathname.endsWith('/contractor_public_pages'))return {ok:false,status:503};return normal(url,options);
 }});try{
  h.start();await flush();assert.deepEqual(h.names(),[]);
  assert.equal(h.timers.size,0,'A failed response clears its loading deadline');
  const caption=h.w.document.querySelector('.orbit-caption');assert.match(caption.textContent,/momentanément indisponibles/);
  const retry=caption.querySelector('button');assert.equal(retry.textContent,'Réessayer');
  fail=false;retry.click();await flush();assert.deepEqual(h.names(),['Entreprise intérieure test','Entreprise polyvalente test']);
  assert.equal(h.timers.size,0,'A successful response clears its loading deadline');
  assert.equal(h.requests.filter(r=>r.url.pathname.endsWith('/contractor_public_pages')).length,2);
 }finally{h.close();}
}

// Fire the real deadline callback deterministically: no 20-second sleep or network.
// A transport that finishes despite cancellation must not refill either timed-out or retried state.
for(const completion of ['before-retry','after-retry']){
 let resolveStalled,indexReads=0;
 const h=harness({fakeTimers:true,fetchOverride:async(url,options,normal)=>{
  if(url.pathname.endsWith('/contractor_public_pages')&&++indexReads===1){
   return new Promise(resolve=>{resolveStalled=()=>resolve({ok:true,json:async()=>[row(interior)]});});
  }
  return normal(url,options);
 }});try{
  h.start();await tick();assert.equal(typeof resolveStalled,'function');
  const deadlines=[...h.timers].filter(([,timer])=>timer.delay===20000);assert.equal(deadlines.length,1);
  assert.match(h.w.document.querySelector('.orbit-caption').textContent,/Chargement/);
  const signal=h.requests[0].options.signal;h.runTimer(deadlines[0][0]);
  assert.equal(signal.aborted,true);assert.deepEqual(h.names(),[]);
  const caption=h.w.document.querySelector('.orbit-caption');assert.match(caption.textContent,/momentanément indisponibles/);
  const retry=caption.querySelector('button');assert.equal(retry.textContent,'Réessayer');
  if(completion==='before-retry'){
   resolveStalled();await flush();assert.deepEqual(h.names(),[]);assert.match(caption.textContent,/momentanément indisponibles/);
  }
  retry.click();await flush();assert.deepEqual(h.names(),['Entreprise intérieure test','Entreprise polyvalente test']);
  if(completion==='after-retry'){
   resolveStalled();await flush();assert.deepEqual(h.names(),['Entreprise intérieure test','Entreprise polyvalente test']);
  }
  assert.equal(h.timers.size,0,'Settled success and stale responses leave no deadline timer');
  assert.equal(h.requests.filter(r=>r.url.pathname.endsWith('/contractor_public_pages')).length,2);
 }finally{h.close();}
}

console.log('PASS safe public index despite private-table 42501, bounded profile hydration, trade filtering beyond row 24, publication/discovery gates, actual orbit DOM, exact and canonical regional territories, interior-only exclusion, stale-response cancellation, bounded feed timeout, server-owned final match and retry.');

