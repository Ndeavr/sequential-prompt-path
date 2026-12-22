// Callback request opened by Clara when no contractor is available or the
// conversation fails. Reuses the existing verified-account request circuit
// (saved server-side with an internal notice). Nothing is sent before the
// visitor taps; success is shown only after the server confirms the save.
(()=>{
const SB='https://clmaqdnphbndvmmqvpff.supabase.co',KEY='sb-clmaqdnphbndvmmqvpff-auth-token';
const ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsbWFxZG5waGJuZHZtbXF2cGZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNTk1NTUsImV4cCI6MjA4ODczNTU1NX0.uqNcgZ8JDldQJ8uDEimstyES8RO8O2ybRJYTcI_KBOk';
const t=(fr,en)=>window.claraCampaignEnglish?en:fr;
const el=(tag,props={},kids=[])=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e;};
function session(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(!s?.access_token||!s.user?.id)return null;if(s.expires_at&&s.expires_at*1000<Date.now()+30000)return null;return s;}catch{return null;}}
function formatPhone(raw){
 const d=raw.replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
 return d.length===10?'('+d.slice(0,3)+') '+d.slice(3,6)+'-'+d.slice(6):raw;
}
const phoneOk=v=>/^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(String(v).replace(/[\s().-]/g,''));
const style=el('style',{textContent:'#claraCallback,#claraCallback *{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}#claraCallback{scroll-margin-top:90px;display:grid;gap:10px;width:min(440px,100%);margin:12px auto 0;padding:16px;border:1px solid #6095a8;border-radius:22px;background:#0b1626f2;color:#f5f8ff;text-align:left}#claraCallback[hidden]{display:none}#claraCallback h3{margin:0;font-size:18px;line-height:1.25}#claraCallback p{margin:0;font-size:15px;line-height:1.4;color:#dce6f7}#claraCallback label{display:grid;gap:4px;font-size:14px;font-weight:650}#claraCallback input:not([type=checkbox]){width:100%;min-height:48px;padding:10px 12px;border-radius:12px;border:1px solid #8fa6c6;background:#fff;color:#17191b;font:inherit;font-size:16px}#claraCallback .cb-consent{display:flex;gap:10px;align-items:flex-start;font-weight:500;min-height:44px}#claraCallback .cb-consent input{width:24px;height:24px;margin:2px 0 0;flex:none}#claraCallback button{min-height:48px;width:100%;border-radius:999px;font:inherit;font-weight:750;cursor:pointer}#claraCallback [role=alert]{color:#ffd0c7;font-weight:650}'});
document.head.append(style);
const panel=el('section',{id:'claraCallback',hidden:true});panel.setAttribute('aria-live','polite');
get('answers').after(panel);
let shown='',owner='',draft={},sending=false;
function goLogin(create){
 saveDialogue();
 let back='/reno-bulles';try{back=window.frameElement?.dataset.resume||back;}catch{}
 try{localStorage.setItem('unpro_return_to',back);}catch{}
 (window.top||window).location.assign((create?'/signup':'/login')+'?returnTo='+encodeURIComponent(back));
}
function description(){
 const f=dialogue.facts||{},kind=dialogue.callbackKind==='tech'?'difficulté technique':'aucun entrepreneur disponible';
 const details=Object.keys(f).sort().filter(k=>!['confirmedLocation','address'].includes(k)&&typeof f[k]==='string'&&f[k].trim()).map(k=>k+' : '+f[k].trim());
 const last=[...(dialogue.history||[])].reverse().find(m=>m.role==='user')?.content;
 return ['Rappel Clara (Réno-Bulles) — '+kind+'.',...details,last?'Dernier message : '+last:'',dialogue.callbackLead?'Réf. demande : '+dialogue.callbackLead:''].filter(Boolean).join(' | ').slice(0,1000);
}
function signIn(){
 panel.replaceChildren(
  el('h3',{textContent:t('Demander un rappel','Request a callback')}),
  el('p',{textContent:t('Connectez-vous pour envoyer votre demande de rappel. Votre projet et vos réponses sont conservés.','Sign in to send your callback request. Your project and answers are kept.')}),
  el('button',{type:'button',className:'action',textContent:t('Me connecter','Sign in'),onclick:()=>goLogin(false)}),
  el('button',{type:'button',textContent:t('Créer un compte','Create an account'),onclick:()=>goLogin(true)}));
}
function form(s){
 const field=(key,label,type,autocomplete)=>{const input=el('input',{type,autocomplete,value:draft[key],required:true});input.oninput=()=>{draft[key]=input.value;};return [el('label',{},[label,input]),input];};
 const [nameLabel,name]=field('name',t('Nom','Name'),'text','name');
 const [phoneLabel,phone]=field('phone',t('Téléphone','Phone'),'tel','tel');
 phone.placeholder='(514) 555-0123';
 phone.onblur=()=>{phone.value=formatPhone(phone.value);draft.phone=phone.value;};
 const [emailLabel,email]=field('email',t('Courriel (facultatif)','Email (optional)'),'email','email');
 email.required=false;
 const [cityLabel,city]=field('city',t('Ville','City'),'text','address-level2');
 const consent=el('input',{type:'checkbox',checked:draft.consent});consent.onchange=()=>{draft.consent=consent.checked;};
 const error=el('p',{role:'alert'});
 const send=el('button',{type:'submit',className:'action',textContent:t('Demander un rappel','Request a callback')});
 const f=el('form',{noValidate:true},[el('h3',{textContent:t('Vos coordonnées','Your contact details')}),nameLabel,phoneLabel,emailLabel,cityLabel,
  el('label',{className:'cb-consent'},[consent,t('J’autorise UNPRO à me rappeler à ce numéro au sujet de ce projet.','I allow UNPRO to call me back at this number about this project.')]),error,send]);
 f.style.cssText='display:grid;gap:10px';
 panel.replaceChildren(f);
 // Prefill from the visitor's own account only; every value stays editable.
 const fill=(input,key,value)=>{if(!draft[key]&&typeof value==='string'&&value.trim()){draft[key]=value.trim();input.value=key==='phone'?formatPhone(draft[key]):draft[key];}};
 fill(city,'city',dialogue.facts?.city||(typeof home==='object'&&home?home.city:''));
 const headers={apikey:ANON,Authorization:'Bearer '+s.access_token};
 const property=home?.propertyId?fetch(SB+'/rest/v1/properties?select=address,postal_code,city&is_active=eq.true&user_id=eq.'+encodeURIComponent(s.user.id)+'&id=eq.'+encodeURIComponent(home.propertyId),{headers}).then(r=>r.ok?r.json():[]).then(rows=>rows[0]).catch(()=>null):null;
 fill(email,'email',s.user.email);
 fill(name,'name',s.user.user_metadata?.full_name);fill(phone,'phone',s.user.phone);
 fetch(SB+'/rest/v1/profiles?select=full_name,phone,email&user_id=eq.'+encodeURIComponent(s.user.id),{headers:{apikey:ANON,Authorization:'Bearer '+s.access_token}})
  .then(r=>r.ok?r.json():[]).then(rows=>{fill(email,'email',rows?.[0]?.email);fill(name,'name',rows?.[0]?.full_name);fill(phone,'phone',rows?.[0]?.phone);}).catch(()=>{});
 f.onsubmit=async event=>{
  event.preventDefault();if(sending)return;error.textContent='';
  if(!draft.name.trim()){error.textContent=t('Indiquez votre nom.','Enter your name.');name.focus();return;}
  if(email.value&&!email.checkValidity()){email.reportValidity();return;}
  if(!phoneOk(draft.phone)){error.textContent=t('Indiquez un numéro de téléphone à 10 chiffres.','Enter a 10-digit phone number.');phone.focus();return;}
  if(draft.city.trim().length<2){error.textContent=t('Indiquez la ville.','Enter your city.');city.focus();return;}
  if(!draft.consent){error.textContent=t('Cochez l’autorisation de rappel.','Please allow us to call you back.');consent.focus();return;}
  const current=session();if(!current||current.user.id!==s.user.id){signIn();return;}
  sending=true;send.disabled=true;send.textContent=t('Envoi…','Sending…');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   const selected=await property;
   const p=selected&&normalize(selected.city)===normalize(draft.city.trim())?selected:null;
   const r=await fetch(SB+'/functions/v1/painting-appointment-request',{method:'POST',signal:controller.signal,
    headers:{apikey:ANON,Authorization:'Bearer '+current.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({name:draft.name.trim(),phone:draft.phone.replace(/\D/g,''),city:draft.city.trim(),description:description(),other_project:true,contact_permission:true,email:draft.email.trim()||undefined,address:p?.address||'',postal_code:p?.postal_code||'',preferred_at:null,attribution:{}})});
   if(r.status===401){signIn();return;}
   const data=r.ok?await r.json():null;
   if(!data?.request_id||data.status!=='pending')throw Error('not_saved');
   // The form may have been left for a new turn meanwhile: never rewrite that conversation.
   if(dialogue.completion!=='callback')return;
   dialogue.completion='callback-sent';dialogue.choices=[{label:t('Nouvelle recherche','New search'),value:'newRequest'}];
   dialogue.reply=t('Merci. Votre demande de rappel est enregistrée.','Thank you. Your callback request has been saved.');
   dialogue.history=[...(dialogue.history||[]),{role:'assistant',content:dialogue.reply}].slice(-20);
   draft.consent=false;
   const saved={name:draft.name.trim(),phone:draft.phone.replace(/\D/g,''),email:draft.email.trim(),city:draft.city.trim()};
   saveDialogue();paintDialogue();
   if(session()?.user.id!==s.user.id)return;
   panel.dataset.receipt=s.user.id;panel.hidden=false;
   const next=el('button',{type:'button',className:'action',textContent:t('Compléter mon profil UNPRO','Complete my UNPRO profile')});
   const status=el('p',{role:'status'});
   panel.replaceChildren(el('h3',{textContent:t('Vos coordonnées','Your contact details')}),el('p',{textContent:Object.values({...saved,phone:formatPhone(saved.phone)}).filter(Boolean).join(' · ')}),next,status);
   next.onclick=async()=>{
    const auth=session();
    if(!auth||auth.user.id!==s.user.id){signIn();return;}
    next.disabled=true;
    try{
     const url=SB+'/rest/v1/profiles?user_id=eq.'+encodeURIComponent(auth.user.id);
     const h={apikey:ANON,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json',Prefer:'return=representation'};
     const read=await fetch(url+'&select=full_name,phone,email,city',{headers:h});
     if(!read.ok)throw Error();
     const [profile]=await read.json();
     if(profile){
      const patch={};let guard='';
      for(const [key,value] of Object.entries({full_name:saved.name,phone:saved.phone,email:saved.email,city:saved.city})){
       if(value&&!profile[key]){patch[key]=value;guard+='&'+key+(profile[key]==null?'=is.null':'=eq.');}
      }
      if(guard){
       const updated=await fetch(url+guard+'&select=user_id',{method:'PATCH',headers:h,body:JSON.stringify(patch)});
       if(!updated.ok||!(await updated.json()).length)throw Error();
      }
     }
     (window.top||window).location.assign('/account');
    }catch{next.disabled=false;status.textContent=t('Rappel enregistré. Profil à compléter dans Mon compte.','Callback saved. Complete your profile in My account.');}
   };
  }catch{
   error.textContent=t('Votre demande n’a pas été envoyée. Vos coordonnées sont conservées : réessayez.','Your request was not sent. Your details are still here. Please try again.');
   send.textContent=t('Réessayer','Try again');
  }finally{clearTimeout(timer);sending=false;send.disabled=false;}
 };
}
function render(){
 const active=dialogue.completion==='callback';
 if(dialogue.completion==='callback-sent'&&panel.dataset.receipt&&panel.dataset.receipt===session()?.user.id)return;
 if(!active){delete panel.dataset.receipt;panel.hidden=true;shown='';if(!sending)panel.replaceChildren();return;}
 const s=session(),key=(dialogue.callbackKind||'none')+':'+(s?s.user.id:'guest')+':'+(window.claraCampaignEnglish?'en':'fr');
 if(shown===key)return;
 if(owner!==(s?.user.id||'')){owner=s?.user.id||'';draft={name:'',phone:'',city:'',email:'',consent:false};}
 panel.hidden=false;
 requestAnimationFrame(()=>{if(!panel.hidden&&panel.getBoundingClientRect().top>innerHeight*.4)panel.scrollIntoView({block:'start'});});
 shown=key;
 if(s)form(s);else signIn();
}
const paint=paintDialogue;
paintDialogue=function(){paint();render();};
render();
})();
