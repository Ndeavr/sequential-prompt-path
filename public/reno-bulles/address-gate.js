// Deterministic address gate + Maude autoplay. Same-origin UNPRO session, canonical `properties` via RLS.
(()=>{
const SB='https://clmaqdnphbndvmmqvpff.supabase.co',KEY='sb-clmaqdnphbndvmmqvpff-auth-token';
const ANON=document.querySelector('script[src$="unpro-api.js"]')&&"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk";
// 1) One shared element, gesture-unlocked, reused for async Maude replies. Ownership token guards every src/pause.
const NativeAudio=window.Audio,shared=new NativeAudio();shared.preload='auto';let unlocked=false,owner=null;
window.Audio=function(src){if(typeof src==='string'&&src.startsWith('blob:')){const t={};owner=t;shared.pause();shared.onended=shared.onerror=shared.onplaying=null;shared.src=src;return shared;}return src===undefined?new NativeAudio():new NativeAudio(src);};
const PRIME='data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='; // real 50 ms of silence (400 frames)
function unlock(){if(unlocked||owner||!shared.paused)return;unlocked=true;const t={};owner=t;try{shared.src=PRIME;const p=shared.play();p&&p.then(()=>{if(owner===t){shared.pause();owner=null;}}).catch(()=>{if(owner===t){owner=null;unlocked=false;}});}catch{if(owner===t){owner=null;unlocked=false;}}}
addEventListener('pointerdown',unlock,{capture:true});addEventListener('keydown',unlock,{capture:true});
// Intro: once per page load (memory only); cancelled by any user turn, mic start or navigation.
const intro={started:false,cancelled:false,controller:null,button:null,timer:null};
function cancelIntro(){if(intro.cancelled)return;intro.cancelled=true;clearTimeout(intro.timer);intro.controller?.abort();intro.button?.remove();intro.button=null;}
window.cancelClaraIntro=cancelIntro;window.__claraSharedAudio=shared;
async function autoIntro(){
 if(window.claraVoicePaused||intro.started||intro.cancelled||currentLine||introduced||currentRecognition||recording)return;
 intro.started=true;
 if(dialogue.history.length){spoken=true;introduced=true;listen();return;}
 dialogue.reply=MAUDE_LINES.intro;paintDialogue();
 await introduce(true);
}
// A microphone gesture uses the unified speech owner, so it cannot cut off the introduction.
addEventListener('hashchange',cancelIntro);
// 2) Address intent never goes back to the LLM.
const RX=/(confirm\w*\s+(l['’]\s*)?adresse|changer\s+(d['’]\s*|mon\s+|l['’]\s*)?adresse|autre\s+adresse|ma\s+(propri[ée]t[ée]|fiche\s+(maison|propri[ée]t[ée]))|cr[ée]er\s+(une|ma)\s+fiche|confirm\w*\s+(the\s+)?address)/i;
const turn=runClaraTurn;
runClaraTurn=function(m){cancelIntro();if(typeof m==='string'&&RX.test(m)&&!turnController)return openAddressGate();return turn(m);};
function session(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(!s?.access_token||!s.user?.id)return null;if(s.expires_at&&s.expires_at*1000<Date.now()+30000)return null;return s;}catch{return null;}}
async function rest(path,s,init={}){const r=await fetch(SB+'/rest/v1/'+path,{...init,headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(init.headers||{})}});if(r.status===401)throw Error('auth');if(!r.ok)throw Error('db');return r.json();}
// Same-tab handoff for the UNPRO-hosted experience: no popup dependency,
// no address in the URL, and no second property writer.
const HANDOFF='reno-address-handoff-v1';
function readHandoff(){
 try{const v=JSON.parse(sessionStorage.getItem(HANDOFF)||'null');return v&&typeof v.request==='string'&&v.expires>Date.now()?v:null;}catch{return null;}
}
function beginAddressBridge(mode,prefill={},ownerId=null){
 const request=crypto.randomUUID();
 try{
  sessionStorage.setItem('clara-dialogue-v1',JSON.stringify(dialogue));
  sessionStorage.setItem(HANDOFF,JSON.stringify({request,mode,ownerId,expires:Date.now()+60*60*1000,...prefill}));
 }catch{
  const status=el('p',{role:'alert',textContent:'Impossible de conserver votre recherche sur cet appareil. Autorisez le stockage du navigateur, puis réessayez.'});
  get('dockBody').append(status);return;
 }
 const path='/reno-bulles/profile?source=unpro&flow=address&mode='+mode+'&request='+encodeURIComponent(request);
 try{(window.top||window).location.assign(path);}catch{window.location.assign(path);}
}
function goLogin(){beginAddressBridge('choose');}
function el(t,props={},kids=[]){const e=Object.assign(document.createElement(t),props);e.append(...kids);return e;}
function resume(p,ownerId){
 home={city:p.city||'',propertyId:p.id,confirmedLocation:true,ownerId};
 try{sessionStorage.setItem('reno-property',JSON.stringify(home));}catch{}
 dialogue.facts={...dialogue.facts,city:p.city||dialogue.facts.city,confirmedLocation:true};saveDialogue();
 if(dockDialog.open)dockDialog.close();
 if(location.hash==='#address'){
  history.replaceState(null,'',location.pathname+'#bubbles');
  try{if(window.top!==window&&window.top.location.hash==='#address')window.top.history.replaceState(null,'','/reno-bulles');}catch{}
 }
 let pending=null;try{pending=sessionStorage.getItem('reno-booking-slug');}catch{}
 if(pending&&Object.hasOwn(actionsByProfile,pending)){
  sessionStorage.removeItem('reno-booking-slug');location.assign('/book/'+encodeURIComponent(pending)+'?source=reno-bulles&property='+encodeURIComponent(p.id));return;
 }
 // Continue the existing qualification or rerun the matcher with the same facts.
 // Do not manufacture a new answer for the language model.
 window.resumeRenoSearch();
}
function exactAddress(address){return /^\d+[A-Za-z]?\s+\S.{2,}/.test((address||'').trim());}
async function openAddressGate(preferredId){
 const body=dockPanel('Adresse du projet','Vérification de votre compte UNPRO…');body.classList.add('shared-profile');
 stopVoiceCapture();cancelIntro();
 const s=session();
 if(!s){
  body.replaceChildren(el('p',{textContent:'Connectez-vous ou créez votre compte UNPRO gratuit. Votre conversation est conservée et vous reviendrez ici.'}),el('button',{type:'button',className:'action',textContent:'Me connecter ou créer mon compte',onclick:goLogin}));return;
 }
 let props,profile;
 try{
  [props,profile]=await Promise.all([
   rest('properties?select=id,address,city,postal_code&user_id=eq.'+encodeURIComponent(s.user.id)+'&is_active=eq.true&order=created_at.desc',s),
   rest('profiles?select=address_line_1,city&user_id=eq.'+encodeURIComponent(s.user.id)+'&limit=1',s)
  ]);
 }catch(e){
  if(e.message==='auth')return goLogin();
  body.replaceChildren(el('p',{role:'alert',textContent:'Impossible de lire vos propriétés pour le moment.'}),el('button',{type:'button',className:'action',textContent:'Réessayer',onclick:()=>openAddressGate(preferredId)}));return;
 }
 if(session()?.user.id!==s.user.id)return goLogin();
 const exact=props.filter(p=>exactAddress(p.address)&&String(p.city||'').trim().length>=2);
 const handoff=readHandoff();
 const selected=preferredId||(handoff?.mode==='add'&&handoff.ownerId===s.user.id?handoff.selectedPropertyId:null);
 const restored=selected&&exact.find(p=>p.id===selected);
 if(restored){
  try{sessionStorage.removeItem(HANDOFF);}catch{}
  return resume(restored,s.user.id);
 }
 if(handoff&&(handoff.mode==='choose'||handoff.ownerId!==s.user.id||handoff.selectedPropertyId)){
  try{sessionStorage.removeItem(HANDOFF);}catch{}
 }
 body.replaceChildren(el('h3',{textContent:'Est-ce la bonne adresse?'}));
 if(selected)body.append(el('p',{role:'alert',textContent:'Cette propriété ne peut pas être sélectionnée. Choisissez une adresse de votre dossier.'}));
 for(const p of exact){
  body.append(el('button',{type:'button',className:'action property-choice',textContent:'Utiliser · '+[p.address,p.city].filter(Boolean).join(', '),onclick:()=>resume(p,s.user.id)}));
 }
 const saved=profile?.[0];
 const profileAddress=String(saved?.address_line_1||'').trim(),profileCity=String(saved?.city||'').trim();
 if(exactAddress(profileAddress)&&profileCity&&!exact.some(p=>normalize(p.address)===normalize(profileAddress)&&normalize(p.city)===normalize(profileCity))){
  body.append(el('button',{type:'button',className:'action property-choice',textContent:'Utiliser · '+profileAddress+', '+profileCity,onclick:()=>beginAddressBridge('add',{address:profileAddress,city:profileCity},s.user.id)}));
 }else if(profileCity&&!exact.length){
  body.append(el('p',{textContent:'Votre ville au dossier : '+profileCity+'. Complétez votre adresse.'}));
 }
 if(!exact.length&&!profileAddress)body.append(el('p',{textContent:'Ajoutez votre première propriété à votre compte UNPRO.'}));
 body.append(el('button',{type:'button',className:'action',textContent:exact.length||profileAddress?'Autre adresse':'Ajouter mon adresse',onclick:()=>beginAddressBridge('add',{city:profileCity||dialogue.facts.city||''},s.user.id)}));
}
try{
 const saved=JSON.parse(sessionStorage.getItem('reno-property')||'null');
 if(saved?.propertyId&&saved.ownerId===session()?.user.id)home=saved;
 else sessionStorage.removeItem('reno-property');
}catch{}
// Reuse canonical leads and match-lead; user JWT/RLS owns every private write.
window.requestRenoMatch=async function(facts){
 const s=session();
 if(!s||!home?.propertyId||home.confirmedLocation!==true)return {status:'address',reply:'Choisissez la propriété pour laquelle vous cherchez un entrepreneur.'};
 const props=await rest('properties?select=id,city,address&id=eq.'+encodeURIComponent(home.propertyId)+'&user_id=eq.'+s.user.id+'&is_active=eq.true',s);
 const property=props[0];
 if(!property||! /\d/.test(property.address||'')||normalize(property.city)!==normalize(facts.city))return {status:'address',reply:'Choisissez la propriété pour ce projet.'};
 const category=[[/isol|insulat/,'isolation'],[/toit|roof/,'toiture'],[/plomb|plumb/,'plomberie'],[/peint|paint/,'peinture'],[/thermopompe|heat|climat/,'thermopompe'],[/cloture|fence/,'cloture'],[/abri|shelter/,'abri-auto']].find(([rx])=>rx.test(normalize(facts.service||'')))?.[1];
 if(!category)throw Error('unsupported_category');
 const project=Object.fromEntries(Object.keys(facts).sort().filter(k=>!['inspectionAvailability','availability','confirmedLocation','address','city'].includes(k)).map(k=>[k,facts[k]]));
 const attic=category==='isolation'&&/entretoit|grenier|attic/.test(normalize([facts.surface,facts.problem,facts.area].join(' ')));
 const material=normalize(facts.material||'');
 const preferred=/cellulose/.test(material)?'cellulose':/fibre de verre|fiberglass/.test(material)?'fiberglass-blown':/minerale/.test(material)?'mineral-wool-batt':/urethane|mousse|spray/.test(material)?'closed-cell':!material||/importe|sais pas|unknown|evaluer/.test(material)?'unknown':'other';
 const projectContext={...project,...(attic?{insulation_zone:'attic',preferred_material:preferred}:{}),language:'fr'};
 // Read-only candidate gates precede every final discrimination question. No
 // lead is created until the server has one real, admissible recommendation.
 const preview=await fetch('/api/reno-bulles/clara-preview',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify({propertyId:property.id,category,project_context:projectContext})});
 if(preview.status===401||preview.status===403)return {status:'address',reply:'Reconnectez-vous et choisissez votre propriété pour poursuivre.'};
 if(!preview.ok)throw Error('matching_unavailable');
 const assessment=await preview.json();
 if(assessment.question==='financing'&&Array.isArray(assessment.choices))return {...assessment,status:'question'};
 if(!Object.hasOwn(assessment,'match'))throw Error('invalid_preview');
 if(!assessment.match)return {...assessment,status:'empty'};
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([s.user.id,property.id,project])));
 const key='reno-match-'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 let leadId=sessionStorage.getItem(key);
 if(!leadId){leadId=crypto.randomUUID();sessionStorage.setItem(key,leadId);}
 // Persist the UUID before sending so a timeout/retry cannot create another request.
 const exists=await rest('leads?select=id&id=eq.'+leadId+'&owner_profile_id=eq.'+s.user.id,s);
 if(!exists.length){
  const attic=category==='isolation'&&/entretoit|grenier|attic/.test(normalize([facts.surface,facts.problem,facts.area].join(' ')));
  const material=normalize(facts.material||'');
  const preferred=/cellulose/.test(material)?'cellulose':/fibre de verre|fiberglass/.test(material)?'fiberglass-blown':/minerale/.test(material)?'mineral-wool-batt':/urethane|mousse|spray/.test(material)?'closed-cell':!material||/importe|sais pas|unknown/.test(material)?'unknown':'other';
  const payload={source:'reno_bulles',qualification:project,project_context:projectContext};
  try{await rest('leads',s,{method:'POST',body:JSON.stringify({id:leadId,owner_profile_id:s.user.id,property_id:property.id,lead_type:'contractor',city:property.city,intent:'improve_home',project_category:category,specialty_needed:facts.surface||facts.problem||category,budget_min:null,budget_max:null,language:'fr',matching_status:'pending',payload})});}
  catch(e){const recovered=await rest('leads?select=id&id=eq.'+leadId+'&owner_profile_id=eq.'+s.user.id,s);if(!recovered.length)throw e;}
 }
 const r=await fetch('/api/reno-bulles/clara-match',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify({leadId})});
 // The existing canonical endpoint remains usable while the voice adapter is awaiting deployment.
 if(r.status===404){
  const matched=await fetch(SB+'/functions/v1/match-lead',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({leadId})});
  if(!matched.ok)throw Error('matching_unavailable');const data=await matched.json();if(data.ok!==true)throw Error('matching_unavailable');
  let matches=data.matches;
  if(data.reused){matches=await rest('matches?select=contractor_id,score&id=eq.'+encodeURIComponent(data.primary_match_id)+'&lead_id=eq.'+leadId,s);matches=matches.map(m=>({...m,id:m.contractor_id}));}
  if(!Array.isArray(matches))throw Error('invalid_matches');
  const winner=matches.filter(m=>typeof m.id==='string'&&typeof m.score==='number'&&Number.isFinite(m.score)).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];
  if(!winner)return {status:'empty',leadId,match:null,reply:'Je n’ai pas trouvé d’entrepreneur admissible pour votre projet pour le moment.'};
  const profiles=await rest('contractors?select=id,business_name,slug&id=eq.'+encodeURIComponent(winner.id)+'&public_status=eq.verified_active',s);
  if(profiles.length!==1)throw Error('profile_unavailable');
  return {status:'matched',leadId,match:{id:winner.id,name:profiles[0].business_name,slug:profiles[0].slug,score:winner.score},reply:'Je vous recommande '+profiles[0].business_name+', l’entrepreneur avec le meilleur score de compatibilité pour votre projet.'};
 }
 if(!r.ok)throw Error('matching_unavailable');
 const data=await r.json();if(typeof data.reply!=='string'||!Object.hasOwn(data,'match'))throw Error('invalid_match');
 return {...data,status:data.match?'matched':'empty',leadId};
};
window.openAddressGate=openAddressGate;
window.beginRenoBooking=async slug=>{
 if(!Object.hasOwn(actionsByProfile,slug))return;
 cancelIntro();stopVoiceCapture();sessionStorage.setItem('reno-booking-slug',slug);
 await openAddressGate();
};
async function wireProfileActions(){
 if(get('publicProfile').hidden)return;
 const slug=lastProfile;if(!Object.hasOwn(actionsByProfile,slug))return;
 get('bookPro').onclick=e=>{e.preventDefault();window.beginRenoBooking(slug);};
 get('quotePro').textContent='Consulter la fiche';
 const call=get('callPro');call.onclick=null;
 // ISR public booking phone verified at https://isroyal.ca/info (2026-11-29).
 const official=actionsByProfile[slug].callPro;
 if(/^tel:\+?\d{10,15}$/.test(official||'')){call.href=official;call.removeAttribute('aria-disabled');return;}
 call.removeAttribute('href');call.setAttribute('aria-disabled','true');
 try{
  const rows=await rest('contractors?select=phone&slug=eq.'+encodeURIComponent(slug)+'&public_status=in.(verified_active,published_pending_verification)',{access_token:ANON});
  if(lastProfile!==slug)return;
  const phone=String(rows[0]?.phone||'').replace(/[\s().-]/g,'');
  if(!/^\+?\d{10,15}$/.test(phone))throw Error('phone');
  call.href='tel:'+phone;call.removeAttribute('aria-disabled');
 }catch{call.onclick=e=>{e.preventDefault();get('feedback').textContent='Le numéro est indisponible. Consultez la fiche de l’entreprise.';};}
}
function scheduleClara(){
 clearTimeout(intro.timer);
 requestAnimationFrame(()=>{intro.timer=setTimeout(()=>{
  if(document.hidden||currentLine||currentRecognition||recording)return;
  if(!get('publicProfile').hidden){spoken=true;speakClara(MAUDE_LINES.profile,listen,!introduced);}
  else autoIntro();
 },1000);});
}
const originalShowPage=showPage;window.removeEventListener('hashchange',originalShowPage);
showPage=function(){originalShowPage();wireProfileActions();scheduleClara();};
window.addEventListener('hashchange',showPage);
const start=()=>{wireProfileActions();if(location.hash==='#address')openAddressGate();else scheduleClara();};
document.readyState==='complete'?start():addEventListener('load',start,{once:true});
})();
