// Deterministic address gate + Maude autoplay. Same-origin UNPRO session, canonical `properties` via RLS.
(()=>{
const SB='https://clmaqdnphbndvmmqvpff.supabase.co',KEY='sb-clmaqdnphbndvmmqvpff-auth-token';
const ANON=document.querySelector('script[src$="unpro-api.js"]')&&"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk";
// 1) One shared, gesture-unlocked element reused for every async Maude reply.
const NativeAudio=window.Audio,shared=new NativeAudio();shared.preload='auto';let unlocked=false;
window.Audio=function(src){if(typeof src==='string'&&src.startsWith('blob:')){shared.pause();shared.onended=shared.onerror=shared.onplaying=null;shared.src=src;return shared;}return src===undefined?new NativeAudio():new NativeAudio(src);};
const SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlock(){if(unlocked||!shared.paused)return;unlocked=true;try{shared.src=SILENT;const p=shared.play();p&&p.then(()=>shared.pause()).catch(()=>{unlocked=false;});}catch{unlocked=false;}}
addEventListener('pointerdown',unlock,{capture:true});addEventListener('keydown',unlock,{capture:true});
async function autoIntro(){
 if(sessionStorage.getItem('rb-intro-played'))return;
 let blob;try{const r=await fetch('/api/reno-bulles/clara-speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'intro'})});if(!r.ok||r.headers.get('X-Clara-Voice')!=='2CjvGoUw3yLswYUbWLpH')return;blob=await r.blob();}catch{return;}
 const url=URL.createObjectURL(blob);
 const play=()=>{const a=new Audio(url);a.onplaying=()=>{introduced=true;spoken=true;crystalState('speaking');sessionStorage.setItem('rb-intro-played','1');};a.onended=()=>{crystalState('idle');maudeAudio=null;};maudeAudio=a;return a.play();};
 try{await play();}catch{ // Autoplay refused: one button, played directly inside the gesture.
  const b=document.createElement('button');b.type='button';b.id='claraAutoplay';b.className='answer-orb';b.textContent='▶ Écouter Clara';
  b.style.cssText='position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 96px);transform:translateX(-50%);z-index:60';
  b.onclick=()=>{unlocked=true;play().catch(()=>{get('feedback').textContent='La voix est momentanément indisponible. Continuez par écrit.';});b.remove();};
  document.body.append(b);
 }
}
// 2) Address intent never goes back to the LLM.
const RX=/(confirm\w*\s+(l['’]\s*)?adresse|changer\s+(d['’]\s*|mon\s+|l['’]\s*)?adresse|autre\s+adresse|ma\s+(propri[ée]t[ée]|fiche\s+(maison|propri[ée]t[ée]))|cr[ée]er\s+(une|ma)\s+fiche|confirm\w*\s+(the\s+)?address)/i;
const turn=runClaraTurn;
runClaraTurn=function(m){if(typeof m==='string'&&RX.test(m)&&!turnController)return openAddressGate();return turn(m);};
function session(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(!s?.access_token||!s.user?.id)return null;if(s.expires_at&&s.expires_at*1000<Date.now()+30000)return null;return s;}catch{return null;}}
async function rest(path,s,init={}){const r=await fetch(SB+'/rest/v1/'+path,{...init,headers:{apikey:ANON,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(init.headers||{})}});if(r.status===401)throw Error('auth');if(!r.ok)throw Error('db');return r.json();}
function goLogin(){const back='/reno-bulles#address';try{localStorage.setItem('unpro_return_to',back);}catch{}(window.top||window).location.assign('/login?returnTo='+encodeURIComponent(back));}
function el(t,props={},kids=[]){const e=Object.assign(document.createElement(t),props);e.append(...kids);return e;}
function resume(p){
 home={city:p.city||'',propertyId:p.id};dialogue.facts={...dialogue.facts,city:p.city||dialogue.facts.city};saveDialogue();
 if(dockDialog.open)dockDialog.close();if(location.hash==='#address'){history.replaceState(null,'',location.pathname+'#bubbles');try{if(window.top!==window&&window.top.location.hash==='#address')window.top.history.replaceState(null,'','/reno-bulles');}catch{}}
 turn('Ma fiche propriété UNPRO est confirmée'+(p.city?' à '+p.city:'')+'. On continue.');
}
async function openAddressGate(){
 const body=dockPanel('Adresse du projet','Vérification de votre compte UNPRO…');body.classList.add('shared-profile');
 const status=el('p',{role:'status'});body.append(status);
 const s=session();
 if(!s){body.replaceChildren(el('p',{textContent:'Connectez-vous ou créez votre compte UNPRO gratuit. Votre conversation est conservée et vous reviendrez ici pour créer votre fiche propriété.'}),el('button',{type:'button',className:'action',textContent:'Me connecter ou créer mon compte',onclick:goLogin}));return;}
 let props;
 try{props=await rest('properties?select=id,address,city,postal_code&user_id=eq.'+s.user.id+'&is_active=eq.true&order=created_at.desc&limit=5',s);}
 catch(e){if(e.message==='auth')return goLogin();body.replaceChildren(el('p',{role:'alert',textContent:'Impossible de lire vos propriétés pour le moment.'}),el('button',{type:'button',className:'action',textContent:'Réessayer',onclick:openAddressGate}));return;}
 const exact=props.filter(p=>/\d/.test(p.address||'')&&(p.address||'').trim().length>4);
 if(exact.length){
  body.replaceChildren(el('h3',{textContent:'Est-ce la bonne adresse?'}));
  for(const p of exact){body.append(el('button',{type:'button',className:'action property-choice',textContent:'Utiliser · '+[p.address,p.city].filter(Boolean).join(', '),onclick:()=>resume(p)}));}
  body.append(el('button',{type:'button',className:'action',textContent:'Changer d’adresse',onclick:()=>form(body,s)}));
 }else form(body,s);
}
function form(body,s){
 const f=el('form',{noValidate:true});
 const field=(id,label,ac,req)=>{const i=el('input',{id,name:id,autocomplete:ac,required:req});i.style.cssText='width:100%;padding:12px;border-radius:12px;margin:4px 0 10px;color:#17191b';return [el('label',{htmlFor:id,textContent:label}),i];};
 const [la,a]=field('rbAddress','Adresse (numéro et rue)','street-address',true),[lc,c]=field('rbCity','Ville','address-level2',true),[lp,pc]=field('rbPostal','Code postal','postal-code',true);
 const err=el('p',{role:'alert'});const save=el('button',{type:'submit',className:'action',textContent:'Créer ma fiche propriété'});
 f.append(la,a,lc,c,lp,pc,err,save);body.replaceChildren(el('h3',{textContent:'Créez votre fiche propriété'}),f);a.focus();
 f.onsubmit=async ev=>{ev.preventDefault();err.textContent='';
  const addr=a.value.trim(),city=c.value.trim(),postal=pc.value.trim().toUpperCase().replace(/\s+/g,'');
  if(!/^\d+[A-Za-z]?\s+\S.{2,}/.test(addr)){err.textContent='Indiquez le numéro civique et la rue (une ville seule ne suffit pas).';return;}
  if(city.length<2){err.textContent='Indiquez la ville.';return;}
  if(!/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(postal)){err.textContent='Code postal invalide (ex. H2Y 1H1).';return;}
  save.disabled=true;save.textContent='Enregistrement…';
  const pf=postal.slice(0,3)+' '+postal.slice(3);
  try{const rows=await rest('properties',s,{method:'POST',body:JSON.stringify({user_id:s.user.id,address:addr,city,postal_code:pf,province:'QC',full_address:addr+', '+city+', QC '+pf})});
   if(!rows?.[0]?.id)throw Error('db');resume(rows[0]);}
  catch(e){if(e.message==='auth')return goLogin();save.disabled=false;save.textContent='Réessayer';err.textContent='La fiche n’a pas été enregistrée. Vos informations sont conservées : réessayez.';}
 };
}
window.openAddressGate=openAddressGate;
const start=()=>{if(location.hash==='#address')openAddressGate();else autoIntro();};
document.readyState==='complete'?start():addEventListener('load',start,{once:true});
})();
