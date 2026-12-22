// Deterministic address gate + Maude autoplay. Same-origin UNPRO session, canonical `properties` via RLS.
(()=>{
const SB='https://clmaqdnphbndvmmqvpff.supabase.co',KEY='sb-clmaqdnphbndvmmqvpff-auth-token';
const ANON=document.querySelector('script[src^="/reno-bulles/unpro-api.js"]')&&"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk";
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
 if(window.renoEntryReady===false||window.claraVoicePaused||intro.started||intro.cancelled||currentLine||introduced||currentRecognition||recording)return;
 intro.started=true;
 if(window.bubbleView!=='search')setBubbleView('search');
 if(dialogue.history.length){await resumeClaraQuestion();return;}
 dialogue.reply=MAUDE_LINES.intro;paintDialogue();
 await introduce(true);
}
// A microphone gesture uses the unified speech owner, so it cannot cut off the introduction.
addEventListener('hashchange',cancelIntro);
// 2) Address intent never goes back to the LLM.
const RX=/(confirm\w*\s+(l['’]\s*)?adresse|changer\s+(d['’]\s*|mon\s+|l['’]\s*)?adresse|autre\s+adresse|ma\s+(propri[ée]t[ée]|fiche\s+(maison|propri[ée]t[ée]))|cr[ée]er\s+(une|ma)\s+fiche|confirm\w*\s+(the\s+)?address)/i;
const turn=runClaraTurn;
runClaraTurn=function(m){
 if(dialogue.paintingEntry && typeof m==='string' && m.trim()){
  const ctx=dialogue.paintingEntry;
  m=ctx.service+' — '+m.trim()+(ctx.city?(ctx.en?' in ':' à ')+ctx.city:'');
  window.frameElement.dataset.entry=m;
 }
 cancelIntro();if(typeof m==='string'&&RX.test(m)&&!turnController)return openAddressGate();return turn(m);};
function session(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(!s?.access_token||!s.user?.id)return null;if(s.expires_at&&s.expires_at*1000<Date.now()+30000)return null;return s;}catch{return null;}}
async function rest(path,s,init={}){const r=await fetch(SB+'/rest/v1/'+path,{...init,headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(init.headers||{})}});if(r.status===401)throw Error('auth');if(!r.ok)throw Error('db');return r.json();}
function campaignFrame(){
 try{return window.frameElement?.dataset.entry ? window.frameElement.dataset : null;}catch{return null;}
}
// Anonymous campaign step signals for the embedding page: step names and codes only, never answers.
// After sign-in the visitor returns to this page outside the campaign frame: the campaign context
// saved by the landing page (same tab, two hours) keeps attribution, tracking and the notice working.
function campaignContext(){
 try{const c=JSON.parse(sessionStorage.getItem('unpro:painting:campaign:v1')||'null');return c&&c.until>Date.now()&&typeof c.attribution==='string'?c:null;}catch{return null;}
}
function marketingConsent(){try{const c=JSON.parse(localStorage.getItem('unpro-cookie-consent')||'null');return c?.version===1&&c.marketing===true;}catch{return false;}}
window.renoFunnel=function(step,extra){try{
 if(campaignFrame()){window.parent.dispatchEvent(new CustomEvent('unpro:reno-funnel',{detail:{step,...(extra||{})}}));return;}
 const ctx=campaignContext();if(!ctx||window.top!==window)return;
 const base={flow:'clara',step,paid:ctx.paid===true,lang:ctx.lang==='en'?'en':'fr'};
 if(extra?.code)window.__lovableEvents?.track?.('project.painting_error',{...base,code:extra.code});
 else window.__lovableEvents?.track?.('project.painting_step',base);
 // Same rule and same dedupe key as the landing page: one lead_created per saved real request, with consent,
 // and only when the server states it is measurable (never an administrator or a test).
 const r=extra?.result,id=r&&r.is_test!==true&&r.ad_measurable===true&&r.status==='pending'&&/^[0-9a-f-]{36}$/i.test(r.request_id||'')?r.request_id:null;
 if(step!=='lead_saved'||!id||ctx.paid!==true||!marketingConsent())return;
 const eventId='painting-request:'+id,key='unpro:painting:measured:v1';
 let seen=[];try{seen=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
 if(seen.includes(eventId))return;
 if(!window.oaiq){const q=(...a)=>{q.q.push(a);};q.q=[];window.oaiq=q;const sdk=document.createElement('script');sdk.async=true;sdk.src='https://bzrcdn.openai.com/sdk/oaiq.min.js';document.head.appendChild(sdk);window.oaiq('consent',false);window.oaiq('init',{pixelId:ctx.pixelId});}
 window.oaiq('consent',true);window.oaiq('measure','lead_created',{type:'customer_action'},{event_id:eventId});
 try{localStorage.setItem(key,JSON.stringify([...seen,eventId].slice(-50)));}catch{}
}catch{}};
// A saved painting lead triggers the internal notice once; the server dedupes and resumes a refused SMS.
async function notifyCampaignLead(leadId,s){
 const source=campaignFrame()||campaignContext();if(!source)return;
 const flag='reno-lead-notice-'+leadId;
 try{
  if(sessionStorage.getItem(flag))return;
  let attribution={};try{attribution=JSON.parse(source.attribution||'{}');}catch{}
  const r=await fetch(SB+'/functions/v1/painting-appointment-request',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({lead_id:leadId,attribution})});
  if(!r.ok){window.renoFunnel('lead_notice_failed',{code:'http_'+r.status});return;}
  const data=await r.json();
  if(data.notification==='provider_accepted')sessionStorage.setItem(flag,'1');
  window.renoFunnel('lead_saved',{result:{request_id:data.request_id,status:data.status,is_test:data.is_test===true,ad_measurable:data.ad_measurable===true}});
 }catch{window.renoFunnel('lead_notice_failed',{code:'network'});}
}
function goLogin(create=false){window.renoFunnel(create===true?'auth_signup':'auth_login');const back=window.renoEntryReady===false?(campaignFrame()?.resume || '/reno-bulles'):'/reno-bulles#address';try{localStorage.setItem('unpro_return_to',back);}catch{}(window.top||window).location.assign((create===true?'/signup':'/login')+'?returnTo='+encodeURIComponent(back));}
function el(t,props={},kids=[]){const e=Object.assign(document.createElement(t),props);e.append(...kids);return e;}
function resume(p){
 const returningToProject=location.hash==='#address'&&dialogue.choices?.some(c=>['accountLogin','accountCreate'].includes(c.value));
 const previousProperty=home?.propertyId;
 home={city:p.city||'',propertyId:p.id,confirmedLocation:true};try{sessionStorage.setItem('reno-property',JSON.stringify(home));}catch{}dialogue.facts={...dialogue.facts,city:p.city||'',confirmedLocation:!!p.city};saveDialogue();
 if(dockDialog.open)dockDialog.close();if(location.hash==='#address'){history.replaceState(null,'',location.pathname+'#bubbles');try{if(window.top!==window&&window.top.location.hash==='#address')window.top.history.replaceState(null,'','/reno-bulles');}catch{}}
 const entering=window.renoEntryReady===false;
 if(entering)unlockNativeEntry();
 const pending=sessionStorage.getItem('reno-booking-slug');
 if(pending&&validSlug(pending)){sessionStorage.removeItem('reno-booking-slug');location.assign('/book/'+encodeURIComponent(pending)+'?source=reno-bulles&property='+encodeURIComponent(p.id));return;}
 if(returningToProject){
  cancelIntro();
  void turn(window.claraCampaignEnglish?'My property in '+p.city+' is confirmed. Let’s continue.':'Ma propriété est confirmée à '+p.city+'. On continue.',true);
  return;
 }
 if(entering){
  const seed=campaignFrame()?.entry;
  if(!seed){scheduleClara();return;}
  cancelIntro();
  if(dialogue.history[0]?.content===seed && previousProperty===p.id){
   paintDialogue();return;
  }
  dialogueUndo=[];lastAudioTicket=null;saveReplyAudioTicket();
  dialogue={history:[],facts:{city:p.city,confirmedLocation:true},reply:'',choices:[],ready:false};
  saveDialogue();syncDialogueFilters();paintDialogue();
  void runClaraTurn(seed);
  return;
 }
 turn(window.claraCampaignEnglish?'My UNPRO property in '+p.city+' is confirmed. Let’s continue.':'Ma fiche propriété UNPRO est confirmée'+(p.city?' à '+p.city:'')+'. On continue.',true);
}
async function openAddressGate(){
 const entering=window.renoEntryReady===false;
 const body=entering?get('renoEntryActions'):dockPanel('Adresse du projet','');body.classList.add('shared-profile');
 if(entering){get('renoEntryTitle').textContent='Votre propriété';body.replaceChildren();}
 const status=el('p',{role:'status'});body.append(status);
 const s=session();
 if(!s){if(entering)get('renoEntryTitle').textContent='';body.replaceChildren(el('button',{type:'button',className:'action',textContent:'Se connecter',onclick:goLogin}));return;}
 let props;
 try{
  const profiles=await rest('profiles?select=full_name&user_id=eq.'+encodeURIComponent(s.user.id),s);
  if(!profiles[0]?.full_name?.trim()){
   body.replaceChildren(el('a',{className:'action',href:'/account',target:'_blank',rel:'noopener',textContent:'Compléter mon nom'}),el('button',{type:'button',className:'action',textContent:'Continuer',onclick:openAddressGate}));return;
  }
  props=await rest('properties?select=id,address,city,postal_code&user_id=eq.'+s.user.id+'&is_active=eq.true&order=created_at.desc&limit=5',s);}
 catch(e){if(e.message==='auth')return goLogin();body.replaceChildren(el('p',{role:'alert',textContent:'Réessayez.'}),el('button',{type:'button',className:'action',textContent:'Réessayer',onclick:openAddressGate}));return;}
 const exact=props.filter(p=>/\d/.test(p.address||'')&&(p.address||'').trim().length>4);
 if(exact.length){
  const remembered=exact.find(p=>p.id===home?.propertyId);
  const requestedCity=campaignFrame()?.entry.split(' à ')[1]?.replace(/ pour mon projet de peinture$/, '');
  const candidate=remembered||exact[0];
  if(entering&&location.hash!=='#address'&&(!requestedCity||normalize(candidate.city||'')===normalize(requestedCity))&&(remembered||exact.length===1)){resume(remembered||exact[0]);return;}
  if(!entering&&remembered&&sessionStorage.getItem('reno-booking-slug')){resume(remembered);return;}
  body.replaceChildren(el('h3',{textContent:'Est-ce la bonne adresse?'}));
  for(const p of exact){body.append(el('button',{type:'button',className:'action property-choice',textContent:(window.claraCampaignEnglish?'Use · ':'Utiliser · ')+[p.address,p.city].filter(Boolean).join(', '),onclick:()=>resume(p)}));}
  body.append(el('button',{type:'button',className:'action',textContent:'Changer d’adresse',onclick:()=>form(body,s)}));
 }else form(body,s);
}
function form(body,s){
 const f=el('form',{noValidate:true});
 const field=(id,label,ac,req)=>{const i=el('input',{id,name:id,autocomplete:ac,required:req});i.style.cssText='box-sizing:border-box;width:100%;padding:12px;border-radius:12px;margin:4px 0 10px;color:#17191b';return [el('label',{htmlFor:id,textContent:label}),i];};
 const [la,a]=field('rbAddress','Adresse (numéro et rue)','street-address',true),[lc,c]=field('rbCity','Ville','address-level2',true),[lp,pc]=field('rbPostal','Code postal','postal-code',true);
 const err=el('p',{role:'alert'});const save=el('button',{type:'submit',className:'action',textContent:'Créer ma fiche propriété'});
 const options=el('div',{}),notice=el('p',{role:'status'});
 let seq=0,timer,token=crypto.randomUUID();
 const manual='Saisie manuelle · adresse à confirmer';
 async function places(params){
  const r=await fetch(SB+'/functions/v1/google-places-autocomplete',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({...params,sessionToken:token,language:window.claraCampaignEnglish?'en':'fr',region:'ca'})});
  if(!r.ok)throw Error('places');
  return r.json();
 }
 function reset(){clearTimeout(timer);options.replaceChildren();notice.textContent=manual;return ++seq;}
 c.oninput=pc.oninput=reset;
 a.oninput=()=>{
  const id=reset(),input=a.value.trim();
  if(input.length<4)return;
  timer=setTimeout(async()=>{
   try{
    const {predictions}=await places({input});
    if(id!==seq||!predictions?.length)return;
    notice.textContent='Sélectionnez votre adresse';
    for(const p of predictions.slice(0,5)){
     const b=el('button',{type:'button',textContent:p.description});
     b.style.cssText='box-sizing:border-box;display:block;text-align:left;padding:12px;width:100%;white-space:normal;overflow-wrap:anywhere';
     b.onclick=async()=>{
      const current=reset();notice.textContent='Vérification…';
      try{
       const {result:d}=await places({place_id:p.place_id});
       if(current!==seq)return;
       token=crypto.randomUUID();
       if(!d?.street_number||!d.street_name||!d.city||!/^q(?:c|uébec|uebec)$/i.test(d.province||''))throw Error('incomplete');
       a.value=d.street_number+' '+d.street_name;c.value=d.city;pc.value=d.postal_code||'';
       notice.textContent=pc.value?'Adresse trouvée · vérifiez les renseignements':'Ajoutez le code postal';
      }catch{if(current===seq)notice.textContent=manual;}
     };
     options.append(b);
    }
   }catch{if(id===seq)notice.textContent=manual;}
  },320);
 };
 f.append(la,a,options,notice,lc,c,lp,pc,err,save);body.replaceChildren(el('h3',{textContent:'Créez votre fiche propriété'}),f);a.focus();
 f.onsubmit=async ev=>{ev.preventDefault();err.textContent='';
  const addr=a.value.trim(),city=c.value.trim(),postal=pc.value.trim().toUpperCase().replace(/\s+/g,'');
  if(!/^\d+[A-Za-z]?\s+\S.{2,}/.test(addr)){err.textContent='Indiquez le numéro civique et la rue (une ville seule ne suffit pas).';return;}
  if(city.length<2){err.textContent='Indiquez la ville.';return;}
  reset();
  save.disabled=true;save.textContent='Enregistrement…';
  const pf=/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(postal)?postal.slice(0,3)+' '+postal.slice(3):'';
  try{const rows=await rest('properties',s,{method:'POST',body:JSON.stringify({user_id:s.user.id,address:addr,city,postal_code:pf||null,province:'QC',full_address:addr+', '+city+', QC '+pf})});
   if(!rows?.[0]?.id)throw Error('db');resume(rows[0]);}
  catch(e){if(e.message==='auth')return goLogin();save.disabled=false;save.textContent='Réessayer';err.textContent='La fiche n’a pas été enregistrée. Vos informations sont conservées : réessayez.';}
 };
}
try{const saved=JSON.parse(sessionStorage.getItem('reno-property')||'null');if(saved?.propertyId)home=saved;}catch{}
// Reuse canonical leads and match-lead; user JWT/RLS owns every private write.
window.requestRenoMatch=async function(facts){
 const s=session();
 if(!s||!home?.propertyId||home.confirmedLocation!==true)return {status:'address',reply:'Choisissez la propriété pour laquelle vous cherchez un entrepreneur.'};
 const profiles=await rest('profiles?select=full_name&user_id=eq.'+encodeURIComponent(s.user.id),s);
 if(!profiles[0]?.full_name?.trim())return {status:'address',reply:'Complétez votre nom dans votre compte UNPRO pour poursuivre.'};
 const props=await rest('properties?select=id,city,address&id=eq.'+encodeURIComponent(home.propertyId)+'&user_id=eq.'+s.user.id+'&is_active=eq.true',s);
 const property=props[0];
 if(!property||! /\d/.test(property.address||'')||normalize(property.city)!==normalize(facts.city))return {status:'address',reply:'Choisissez la propriété pour ce projet.'};
 const category=[[/isol|insulat/,'isolation'],[/toit|roof/,'toiture'],[/plomb|plumb/,'plomberie'],[/peint|paint/,'peinture'],[/thermopompe|heat|climat/,'thermopompe'],[/cloture|fence/,'cloture'],[/abri|shelter/,'abri-auto']].find(([rx])=>rx.test(normalize(facts.service||'')))?.[1];
 if(!category)throw Error('unsupported_category');
 const project=Object.fromEntries(Object.keys(facts).sort().filter(k=>!['inspectionAvailability','availability','confirmedLocation','address','city'].includes(k)).map(k=>[k,facts[k]]));
 const attic=category==='isolation'&&/entretoit|grenier|attic/.test(normalize([facts.surface,facts.problem,facts.area].join(' ')));
 const material=normalize(facts.material||'');
 const preferred=/cellulose/.test(material)?'cellulose':/fibre de verre|fiberglass/.test(material)?'fiberglass-blown':/minerale/.test(material)?'mineral-wool-batt':/urethane|mousse|spray/.test(material)?'closed-cell':!material||/importe|sais pas|unknown|evaluer/.test(material)?'unknown':'other';
 const projectContext={...project,...(attic?{insulation_zone:'attic',preferred_material:preferred}:{}),language:window.claraCampaignEnglish?'en':'fr'};
 // Read-only candidate gates precede every final discrimination question. No
 // lead is created until the server has one real, admissible recommendation.
 const preview=await fetch('/api/reno-bulles/clara-preview',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify({propertyId:property.id,category,project_context:projectContext})});
 if(preview.status===401||preview.status===403)return {status:'address',reply:'Reconnectez-vous et choisissez votre propriété pour poursuivre.'};
 if(!preview.ok)throw Error('matching_unavailable');
 const assessment=await preview.json();
 if(assessment.question==='financing'&&Array.isArray(assessment.choices))return {...assessment,status:'question'};
 if(!Object.hasOwn(assessment,'match'))throw Error('invalid_preview');
 if(!assessment.match)return {...assessment,status:'empty'};
 // A test property can display the canonical read-only preview, never create a lead.
 if(/^\s*\[SANDBOX\]/i.test(property.address)){
  const reply=window.claraCampaignEnglish?'I recommend '+assessment.match.name+' for your project.':assessment.reply;
  return {...assessment,reply,status:'matched',previewOnly:true,audioTicket:window.claraCampaignEnglish?null:assessment.audioTicket};
 }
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
  try{await rest('leads',s,{method:'POST',body:JSON.stringify({id:leadId,owner_profile_id:s.user.id,property_id:property.id,lead_type:'contractor',city:property.city,intent:'improve_home',project_category:category,specialty_needed:facts.surface||facts.problem||category,budget_min:null,budget_max:null,language:window.claraCampaignEnglish?'en':'fr',matching_status:'pending',payload})});}
  catch(e){const recovered=await rest('leads?select=id&id=eq.'+leadId+'&owner_profile_id=eq.'+s.user.id,s);if(!recovered.length)throw e;}
 }
 if(category==='peinture')void notifyCampaignLead(leadId,s);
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
  return {status:'matched',leadId,match:{id:winner.id,name:profiles[0].business_name,slug:profiles[0].slug,score:winner.score},reply:window.claraCampaignEnglish?'I recommend '+profiles[0].business_name+' for your project.':'Je vous recommande '+profiles[0].business_name+', l’entrepreneur avec le meilleur score de compatibilité pour votre projet.'};
 }
 if(!r.ok)throw Error('matching_unavailable');
 const data=await r.json();if(typeof data.reply!=='string'||!Object.hasOwn(data,'match'))throw Error('invalid_match');
 if(window.claraCampaignEnglish&&data.match?.name){
  data.reply='I recommend '+data.match.name+' for your project.';
  data.audioTicket=null;
 }
 return {...data,status:data.match?'matched':'empty',leadId};
};
window.openAddressGate=openAddressGate;
window.renoAccountChoice=create=>{saveDialogue();goLogin(create);};
window.campaignAccountPrompt=()=>{
 const frame=campaignFrame();
 if(!frame||session())return null;
 const en=frame.resume.includes('lang=en');
 return {en,reply:en?'To confirm your address, can you sign in? You can also create an account in under a minute.':'Pour confirmer votre adresse, pouvez-vous vous connecter à votre compte? Vous pouvez aussi en créer un en moins d’une minute.',
 choices:[{label:en?'Sign in':'Me connecter',value:'accountLogin'},{label:en?'Create an account':'Créer un compte',value:'accountCreate'}]};
};
function validSlug(slug){return typeof slug==='string'&&/^[a-z0-9][a-z0-9-]{0,119}$/i.test(slug);}
window.beginRenoBooking=async slug=>{
 if(!validSlug(slug))return;
 cancelIntro();stopVoiceCapture();sessionStorage.setItem('reno-booking-slug',slug);
 await openAddressGate();
};
function wireProfileActions(){
 if(get('publicProfile').hidden)return;
 const slug=lastProfile;if(!Object.hasOwn(actionsByProfile,slug))return;
 get('bookPro').onclick=e=>{e.preventDefault();window.beginRenoBooking(slug);};
 get('quotePro').textContent='Consulter la fiche';
 const call=get('callPro');call.hidden=true;call.removeAttribute('href');call.onclick=null;
}
function scheduleClara(){
 clearTimeout(intro.timer);
 requestAnimationFrame(()=>{intro.timer=setTimeout(()=>{
  if(window.renoEntryReady===false||window.claraVoicePaused||document.hidden||currentLine||currentRecognition||recording)return;
  if(!get('publicProfile').hidden){spoken=true;speakClara(MAUDE_LINES.profile,listen,!introduced);}
  else autoIntro();
 },0);});
}
const originalShowPage=showPage;window.removeEventListener('hashchange',originalShowPage);
showPage=function(){originalShowPage();wireProfileActions();scheduleClara();};
window.addEventListener('hashchange',showPage);
function unlockNativeEntry(){
 window.renoEntryReady=true;get('renoEntryGate').hidden=true;document.body.classList.remove('reno-locked');
 for(const node of document.querySelectorAll('#bubblePage,#publicProfile,.forge-dock'))node.inert=false;
}
window.renoEntryReady=false;
async function speakContext(stage,en,city=''){
 if(window.claraVoicePaused)return;
 if(document.hidden){
  const version=turnVersion;
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&turnVersion===version&&!currentLine&&!turnController&&!currentRecognition&&!recording)
    void speakContext(stage,en,city);
  },{once:true});
  return;
 }
 stopClaraSpeech();spoken=true;
 const token={},controller=new AbortController();
 currentLine=token;maudeRequest=controller;
 const locale=en?'en':'fr';
 const key='paint-'+stage+'-'+locale+(stage==='start'?'-'+city:'');
 get('voiceLabel').textContent=en?'Preparing audio…':'Clara prépare sa réponse…';
 try{
  let blob;
  try{blob=await requestClaraAudio('/api/reno-bulles/clara-speech',{key},controller);}
  catch(error){
   if(currentLine!==token||controller.signal.aborted||error.message!=='temporary')throw error;
   await new Promise(resolve=>setTimeout(resolve,600));
   if(currentLine!==token||controller.signal.aborted||document.hidden||window.claraVoicePaused)return;
   blob=await requestClaraAudio('/api/reno-bulles/clara-speech',{key},controller);
  }
  if(currentLine!==token)return;
  await playClaraAudio(blob,controller,token,()=>{introduced=true;});
  if(currentLine!==token)return;
  currentLine=null;maudeAudio=null;maudeRequest=null;crystalState('idle');
  if(stage!=='property'&&!window.claraVoicePaused&&!document.hidden)void listen();
 }catch(error){
  if(currentLine!==token)return;
  currentLine=null;maudeAudio=null;maudeRequest=null;crystalState('idle');
  if(error.name==='AbortError')return;
  get('feedback').textContent=en?'Tap to retry audio or choose a bubble.':'Touchez pour réessayer la voix ou choisissez une bulle.';
  pendingClaraPlayback={cancel(){},retry:()=>speakContext(stage,en,city)};
  window.refreshClaraVoiceControl?.();
 }
}
window.speakCampaignPrompt=speakContext;
function beginCampaign(frame){
 const params=new URLSearchParams(frame.resume.split('?')[1]);
 const en=params.get('lang')==='en', city=params.get('ville')||'';
 const painting=params.get('service')==='peinture intérieure';
 const askTiming=painting;
 const service=en?'Interior painting':'Peinture intérieure';
 const context=service+(city?(en?' in ':' à ')+city:'');
 const greeting=en?"Hi! I see you’re looking for a painter for your home"+(city?' in '+city:'')+'.':
  "Bonjour! Je vois que vous cherchez un peintre pour votre propriété"+(city?' à '+city:'')+'.';
 const reply=en?'When would you like the work done?':'Vous aimeriez réaliser les travaux à quel moment?';
 const labels=en?['As soon as possible','Within a month','Later']:['Dès que possible','D’ici un mois','Plus tard'];
 cancelIntro();
 unlockNativeEntry();
 window.bubbleView='search';
 window.renoRecommendation=null;
 recentWorkVersion++;
 dialogueUndo=[];lastAudioTicket=null;saveReplyAudioTicket();
 home=null;
 dialogue={history:[],facts:city?{city}: {},reply:en?'One moment…':'Un instant…',choices:[],ready:false};
 if(askTiming){
  dialogue.paintingEntry={service:params.get('scope')?frame.entry:service,city:params.get('scope')?'':city,en};
  const scope=params.get('scope');
  if(scope==='house'||scope==='rooms')dialogue.facts.projectScope=en?(scope==='house'?'The whole house':'A few rooms'):(scope==='house'?'Toute la maison':'Quelques pièces');
  dialogue.facts.service=service;
  dialogue.facts.paintingLocation=en?'interior':'intérieur';
  dialogue.history=[{role:'user',content:context},{role:'assistant',content:greeting+' '+reply}];
  dialogue.reply=greeting+' '+reply;
  dialogue.choices=labels.map(label=>({label,value:label}));
  get('transcript').hidden=true;get('transcript').textContent='';
 }
 dockCurrent('search');syncDialogueFilters();paintDialogue();
 get('writeAnswer').open=false;
 window.claraCampaignEnglish=en;
 if(askTiming)speakContext('start',en,city);
 else void turn(frame.entry);
}
function restorePaintingChoices(){
 if(location.hash!=='#address')return;
 const marker=/^reno-(en|fr)([012])([01])$/.exec(new URLSearchParams(location.search).get('resume')||'');
 if(!marker)return;
 const en=marker[1]==='en';
 window.claraCampaignEnglish=en;
 const timing=(en?['As soon as possible','Within a month','Later']:['Dès que possible','D’ici un mois','Plus tard'])[Number(marker[2])];
 const projectScope=(en?['The whole house','A few rooms']:['Toute la maison','Quelques pièces'])[Number(marker[3])];
 const service=en?'Interior painting':'Peinture intérieure';
 const facts={service,paintingLocation:en?'interior':'intérieur',timing,projectScope};
 dialogue={facts,ready:false,history:[{role:'user',content:[service,timing,projectScope].join(' — ')}],
  reply:en?'Choose your property':'Choisissez votre propriété',choices:[{label:en?'Sign in':'Me connecter',value:'accountLogin'}]};
 window.bubbleView='search';
 saveDialogue();
}
const start=()=>{
 window.claraCampaignEnglish=campaignFrame()?.resume?.includes('lang=en')===true;
 restorePaintingChoices();
 wireProfileActions();
 const frame=campaignFrame();
 if(frame?.resume?.startsWith("/conversation?") && !location.hash){beginCampaign(frame);return;}
 for(const node of document.querySelectorAll('#bubblePage,#publicProfile,.forge-dock'))node.inert=true;
 void openAddressGate();
};
document.readyState==='complete'?start():addEventListener('DOMContentLoaded',start,{once:true});
})();

