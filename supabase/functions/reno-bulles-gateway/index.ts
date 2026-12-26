// @ts-nocheck
import { handleRenoBullesTurn } from "../_shared/renoBullesTurn.ts";
import { handleGrowthTurn } from "../_shared/growthTurn.ts";
import { brokerPrompt } from "../_shared/brokerIntake.ts";
// Narrow transport adapter: canonical alex-chat owns conversation; no business writes.
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const MAUDE_VOICE_ID='2CjvGoUw3yLswYUbWLpH';
const MATHILDE_VOICE_ID='6DxNjjgC78TfjXZkyocP';
const campaignLines={
 'paint-walls-fr':'Dans quel état sont vos murs?',
 'paint-walls-en':'What condition are your walls in?',
 'paint-scope-fr':'C’est pour toute la maison ou quelques pièces?',
 'paint-scope-en':'Is it for the whole house or a few rooms?',
 'paint-account-fr':'Pour confirmer votre adresse, pouvez-vous vous connecter à votre compte? Vous pouvez aussi en créer un en moins d’une minute.',
 'paint-account-en':'To confirm your address, can you sign in? You can also create an account in under a minute.',
 'paint-property-fr':'Pour quelle propriété souhaitez-vous ces travaux?',
 'paint-property-en':'Which property is this for?'
};
// Only server-approved prompts and city names can reach synthesis.
for(const city of ['', 'Laval','Montréal','Terrebonne','Longueuil','Brossard','Boucherville','Saint-Lambert','Saint-Bruno-de-Montarville','La Prairie','Candiac','Chambly','Saint-Hubert','Saint-Eustache','Repentigny','Blainville']){
 campaignLines['paint-start-fr-'+city]='Bonjour! Je vois que vous cherchez un peintre pour votre propriété'+(city?' à '+city:'')+'. Vous aimeriez réaliser les travaux à quel moment?';
 campaignLines['paint-start-en-'+city]='Hi! I see you’re looking for a painter for your home'+(city?' in '+city:'')+'. When would you like the work done?';
}
const maudeLines={
  "referral-fr-source": "D’où vient ce lead?",
  "referral-fr-client_name": "Comment s’appelle le propriétaire?",
  "referral-fr-contact": "Comment puis-je joindre le propriétaire?",
  "referral-fr-city_or_postal": "Où se trouve le projet?",
  "referral-fr-service_requested": "Quel service faut-il?",
  "referral-fr-project_description": "Quels travaux faut-il faire?",
  "referral-fr-transfer_reason": "Pourquoi souhaitez-vous passer le relais?",
  "referral-fr-transfer_reason_other": "Pouvez-vous préciser la raison?",
  "referral-fr-details": "Voulez-vous ajouter des précisions?",
  "referral-fr-address": "Quelle est l’adresse du projet?",
  "referral-fr-timeline": "Quand faut-il faire les travaux?",
  "referral-fr-declared_agreement_mode": "Comment avez-vous obtenu l’accord?",
  "referral-fr-declared_agreement_date": "Quand avez-vous reçu l’accord?",
  "referral-fr-attestation": "Puis-je transmettre ce projet à UNPRO?",
  "referral-en-source": "Where did this lead come from?",
  "referral-en-client_name": "What’s the homeowner’s name?",
  "referral-en-contact": "How can I reach the homeowner?",
  "referral-en-city_or_postal": "Where is the project?",
  "referral-en-service_requested": "What service is needed?",
  "referral-en-project_description": "What work needs to be done?",
  "referral-en-transfer_reason": "Why are you referring this project?",
  "referral-en-transfer_reason_other": "Can you tell me why?",
  "referral-en-details": "Would you like to add details?",
  "referral-en-address": "What’s the project address?",
  "referral-en-timeline": "When should work begin?",
  "referral-en-declared_agreement_mode": "How did the homeowner agree?",
  "referral-en-declared_agreement_date": "When did the homeowner agree?",
  "referral-en-attestation": "May I send this project to UNPRO?",
"0": "Dans quelle ville se trouve votre projet?", "1": "Qu’est-ce que vous aimeriez faire chez vous?", "2": "Vous avez une idée du budget pour ces travaux?", "3": "Et idéalement, vous aimeriez commencer quand?", "4": "Petite question avant de choisir : est-ce qu’il y aura un chat à la maison pendant les travaux?", "5": "Voici les pros qui cadrent le mieux avec ce que vous m’avez dit. Touchez une bulle pour voir sa fiche.", "6": "Quelle partie voulez-vous isoler?", "7": "Quel problème rencontrez-vous surtout?", "8": "Avez-vous une préférence de matériau?", "9": "Où ressentez-vous surtout le froid?", "10": "L’isolation de votre entretoit a-t-elle déjà été vérifiée?", "11": "Qu’aimeriez-vous faire en premier?", "12": "Qu’aimeriez-vous améliorer dans votre entretoit?", "13": "Que se passe-t-il avec votre toiture?", "14": "Quel est votre besoin en plomberie?", "15": "Où voulez-vous faire peindre?", "16": "Quel est votre besoin pour la thermopompe?", "17": "Quel projet de clôture avez-vous en tête?", "18": "Quel type d’abri faut-il installer?", "19": "Qu’est-ce qu’on règle chez vous?", "20": "Ce pro ressort avec vos critères. Touchez sa bulle pour découvrir sa fiche.", "21": "On peut élargir un peu la recherche. Vous pouvez revenir à la question précédente pour changer un critère.", "22": "C’est pour votre résidence à Laval, c’est ça?", "23": "C’est pour votre résidence à Montréal, c’est ça?", "24": "C’est pour votre résidence à Terrebonne, c’est ça?", "25": "C’est pour votre résidence à Longueuil, c’est ça?", "intro": "Bonjour, moi c’est Clara. Parlez-moi de votre projet, je vais vous aider à trouver le bon pro.", "profile": "Je reste avec vous. Souhaitez-vous prendre rendez-vous, demander une soumission ou appeler ce professionnel?", "followup": "Je suis toujours là. Quel professionnel souhaitez-vous regarder ensemble? Vous pouvez toucher sa bulle ou dire son nom.", "demoProfile": "Cette fiche est une démonstration. Que souhaitez-vous faire? Je vous aiderai à poursuivre avec un professionnel réel.", "demoNext": "Vous souhaitez poursuivre avec un professionnel. Cette fiche de démonstration ne permet pas de réserver. Touchez Trouver un professionnel avec Clara pour continuer avec votre projet.", "bookingNext": "Vous souhaitez prendre rendez-vous. Touchez Ouvrir la prise de rendez-vous pour choisir votre disponibilité sur le site du professionnel.", "quoteNext": "Vous souhaitez une soumission. Touchez Ouvrir la demande de soumission pour poursuivre avec ce professionnel.", "callNext": "Vous souhaitez appeler ce professionnel. Touchez Appeler maintenant pour lancer l’appel.", "clarify": "J’ai bien reçu votre réponse. J’ai besoin de préciser le point suivant.", "explainBudget": "Le budget aide à orienter la recherche. Une estimation suffit, et vous pouvez choisir de le préciser plus tard.", "explainLocation": "La ville sert à trouver les professionnels qui desservent votre secteur. Vous pouvez confirmer la résidence mémorisée ou choisir une autre adresse.", "explainPet": "Cette information sert à préparer une visite adaptée à votre maison. Vous pouvez passer cette question.", "explainLimits": "Je peux vous guider dans les choix de ce parcours. Pour une question technique détaillée, le bouton Expliquer à Clara permet de poursuivre avec le contexte de votre projet.", "otherAddress": "D’accord, je sélectionne Autre adresse. Dans quelle ville se trouve votre projet?"};
// Keep evaluation-visit preferences separate from the construction timeline.
function conciseClaraReply(reply){
 return reply.replace(/^(?:(?:C[’']est (?:noté|parfait|entendu)|D[’']accord|Parfait|Bien reçu|Merci)[^?]*?[.!]\s*)+/i,'').trim()||reply;
}
function refineClaraTurn(result,state,message){
 const prior=state?.facts||{};
 const facts={...(prior.inspectionAvailability?{inspectionAvailability:prior.inspectionAvailability}:{}),...result.facts};
 let reply=conciseClaraReply(result.reply);
 let choices=result.choices;
 const isolation=/isol|entretoit/i.test(String(facts.service||prior.service||''));
 const visitQuestion=/quel moment|moment de la journ[ée]e|disponibilit[ée]|horaire|matin|apr[èe]s.midi|jour.*soir/i.test(state?.currentQuestion||'');
 const timeAnswer=/\b(soir|jour|matin|semaine|week.end)|peu importe/i.test(message);
 if(visitQuestion&&timeAnswer){
  facts.availability=message;
  facts.inspectionAvailability=message;
  facts.timing=prior.timing??null;
 }
 // Preserve the contextual material/condition question and its own short choices.
 const scheduleQuestion=/\?/.test(reply)&&(/moment de la journ[ée]e|disponibilit[ée]|horaire|jour ou.*soir/i.test(reply)||choices.some(c=>/^(soirs?|le soir|fins? de semaine|en semaine|le jour|matin[ée]e?|apr[èe]s.midi)$/i.test(c.label)));
 if(visitQuestion&&timeAnswer){reply=reply.replace(/pour (?:les travaux|la r[ée]alisation)/gi,'pour l’inspection');}
 const searchConfirmation=/souhaitez.vous|voulez.vous|puis.je|confirmez.vous/i.test(reply)&&/chercher|rechercher|lancer la recherche|confirmer.*(?:crit[èe]res|recherche)/i.test(reply);
 if(searchConfirmation&&facts.service&&facts.city&&facts.timing&&(facts.problem||facts.surface||facts.area||facts.projectScope)){result.ready=true;reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';choices=[];}
 const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.,!?]/g,'').trim();
 const input=normalized(message);
 const cityName=normalized(facts.city||prior.city);
 const explicitCity=cityName&&(input===cityName||input==='a '+cityName||input==='à '+cityName||input==='je suis a '+cityName);
 const priorCityConfirmed=prior.confirmedLocation===true&&normalized(prior.city)===cityName&&!/\b(non|pas|autre|corriger)\b/.test(input);
 if(explicitCity||priorCityConfirmed)facts.confirmedLocation=true;
 const yesNo=choices.some(c=>/^oui\b/i.test(c.label))&&choices.some(c=>/^non\b/i.test(c.label));
 const repeatsCity=cityName&&normalized(reply).includes(cityName)&&/habit|situ|bien|confirm|exact|c.est.*[çc]a/i.test(reply);
 // A city explicitly supplied by the user needs no extra yes/no turn.
 if(yesNo&&repeatsCity&&(explicitCity||priorCityConfirmed)){
  facts.city=facts.city||prior.city;facts.confirmedLocation=true;
  const known={...prior,...facts};
  let labels=[];
  if(!known.service){reply='Quels travaux avez-vous en tête?';labels=['Isolation','Toiture','Plomberie','Peinture'];}
  else if(!known.problem&&!known.surface){reply=isolation?'Quelle partie souhaitez-vous isoler?':'Quel est votre besoin pour ce projet?';labels=isolation?['Entretoit','Murs','Plancher','Je ne sais pas']:['Inspection','Réparation','Remplacement','Je ne sais pas'];}
  else if(!known.timing){reply='Quand souhaitez-vous réaliser les travaux?';labels=['Dès que possible','Dans les prochains mois','L’année prochaine','Peu importe'];}
  else{reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';result.ready=true;}
  choices=labels.map(label=>({label,value:label}));
 }
 // Appointment slots are chosen only after a real recommendation, never a qualification gate.
 if(!state?.selectedProfile&&(scheduleQuestion||result.ready&&!reply.includes('?'))){
  const known={...prior,...facts};
  if(!known.service){reply='Quels travaux avez-vous en tête?';choices=['Isolation','Toiture','Plomberie','Peinture'].map(label=>({label,value:label}));result.ready=false;}
  else if(!known.city){reply='Dans quelle ville se trouve votre projet?';choices=[];result.ready=false;}
  else if(!known.problem&&!known.surface&&!known.area&&!known.material){reply='Quel est votre besoin pour ce projet?';choices=[];result.ready=false;}
  else if(!known.timing){reply='Quand souhaitez-vous réaliser les travaux?';choices=['Dès que possible','Dans les prochains mois','L’année prochaine','Peu importe'].map(label=>({label,value:label}));result.ready=false;}
  else{reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';choices=[];result.ready=true;}
 }
 if(reply.includes('?'))result.ready=false;
 return {...result,reply,choices,facts};
}

// Private Sites adapter to UNPRO's canonical Clara endpoint. No business writes.
const encoder=new TextEncoder();
async function speechSignature(payload,secret){const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=await crypto.subtle.sign('HMAC',key,encoder.encode(payload));return Array.from(new Uint8Array(sig),x=>x.toString(16).padStart(2,'0')).join('');}
async function issueSpeechTicket(text,secret){const payload=JSON.stringify({text,expires:Date.now()+300000});return {payload,signature:await speechSignature(payload,secret)};}
async function readSpeechTicket(ticket,secret){
 if(!ticket||typeof ticket.payload!=='string'||ticket.payload.length>6000||typeof ticket.signature!=='string')return null;
 const sig=await speechSignature(ticket.payload,secret);if(sig.length!==ticket.signature.length)return null;let difference=0;for(let i=0;i<sig.length;i++)difference|=sig.charCodeAt(i)^ticket.signature.charCodeAt(i);if(difference)return null;
 const data=JSON.parse(ticket.payload);return data.expires>Date.now()&&typeof data.text==='string'&&data.text.length<=2000?data.text:null;
}
async function claraTurn(request,env){
 if(request.method!=='POST')return json({},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({},403);
 const raw=await request.text();if(raw.length>40000)return json({},413);
 let body;try{body=JSON.parse(raw);}catch{return json({},400);}
 if(typeof body.message!=='string'||!body.message.trim()||body.message.length>2000)return json({},400);
 if(!Array.isArray(body.history)||body.history.length>20)return json({},400);
 const history=body.history.filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,2000)}));
 try{
 const r=await handleRenoBullesTurn(request,{action:'reno_bulles_turn',message:body.message,history,state:body.state||{}},env.LOVABLE_API_KEY,{},raw.length);
 if(!r.ok)return json({error:r.status===429?'rate_limit':'conversation_unavailable'},r.status===429?429:502);
 let result=await r.json();if(typeof result.reply!=='string'||!result.reply.trim()||result.reply.length>2000||!Array.isArray(result.choices)||typeof result.facts!=='object')return json({error:'invalid_conversation'},502);
 result=refineClaraTurn(result,body.state,body.message);
 const keys=['paintingLocation','projectScope','surfaceCondition','financingPreference','inspectionAvailability','service','city','address','propertyType','problem','surface','area','material','timing','availability','priority','budget','confirmedLocation'];
 const facts=Object.fromEntries(keys.filter(k=>typeof result.facts[k]==='string'||typeof result.facts[k]==='boolean'||result.facts[k]===null).map(k=>[k,result.facts[k]]));
 return json({reply:result.reply,facts,ready:result.ready===true,choices:result.choices.slice(0,4).filter(c=>c&&typeof c.label==='string'&&typeof c.value==='string'),audioTicket:env.ELEVENLABS_API_KEY?await issueSpeechTicket(result.reply,env.ELEVENLABS_API_KEY):null});
 }catch{return json({error:'conversation_unavailable'},502);}
}
async function claraMatch(request,env){
 if(request.method!=='POST')return json({},405);
 const raw=await request.text();if(raw.length>500)return json({},413);
 let leadId;try{leadId=JSON.parse(raw).leadId;}catch{return json({},400);}
 if(typeof leadId!=='string'||!/^[0-9a-f-]{36}$/i.test(leadId))return json({},400);
 const authorization=request.headers.get('authorization');if(!authorization?.startsWith('Bearer '))return json({},401);
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:authorization,'Content-Type':'application/json'};
 const read=async(path)=>{const r=await fetch(env.SUPABASE_URL+'/rest/v1/'+path,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('read_failed');return r.json();};
 try{
  // User JWT + RLS, never a service-role read or a client-supplied contractor.
  const leads=await read('leads?select=id,lead_type&id=eq.'+leadId);
  if(leads.length!==1||leads[0].lead_type!=='contractor')return json({},403);
  const r=await fetch(env.SUPABASE_URL+'/functions/v1/match-lead',{method:'POST',headers,body:JSON.stringify({leadId}),signal:AbortSignal.timeout(55000)});
  if(!r.ok)return json({error:'matching_unavailable'},r.status===401||r.status===403?r.status:502);
  const data=await r.json();if(data.ok!==true)throw Error('matching_failed');
  let rows=data.matches;
  if(data.reused){rows=await read('matches?select=contractor_id,score&id=eq.'+encodeURIComponent(data.primary_match_id)+'&lead_id=eq.'+leadId);rows=rows.map(m=>({...m,id:m.contractor_id}));}
  if(!Array.isArray(rows))throw Error('invalid_matches');
  const winner=rows.filter(m=>typeof m.id==='string'&&typeof m.score==='number'&&Number.isFinite(m.score)).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];
  let match=null;
  if(winner){const profiles=await read('contractors?select=id,business_name,slug&id=eq.'+encodeURIComponent(winner.id)+'&public_status=eq.verified_active');
   if(profiles.length!==1)throw Error('profile_unavailable');
   match={id:winner.id,name:profiles[0].business_name,slug:profiles[0].slug,score:winner.score};
  }
  const reply=match?'Je vous recommande '+match.name+', l’entrepreneur avec le meilleur score de compatibilité pour votre projet.':'Je n’ai pas trouvé d’entrepreneur admissible pour votre projet pour le moment.';
  return json({match,reply,audioTicket:env.ELEVENLABS_API_KEY?await issueSpeechTicket(reply,env.ELEVENLABS_API_KEY):null});
 }catch{return json({error:'matching_unavailable'},502);}
}

async function claraPreview(request,env){
 if(request.method!=='POST')return json({},405);
 const authorization=request.headers.get('authorization');if(!authorization?.startsWith('Bearer '))return json({error:'authentication_required'},401);
 const raw=await request.text();if(raw.length>12000)return json({},413);
 let body;try{body=JSON.parse(raw);}catch{return json({},400);}
 if(typeof body.propertyId!=='string'||typeof body.category!=='string'||!body.project_context)return json({},400);
 try{
  const r=await fetch(env.SUPABASE_URL+'/functions/v1/match-lead',{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({action:'reno_preview',propertyId:body.propertyId,category:body.category,project_context:body.project_context})});
  if(!r.ok)return json({error:'matching_unavailable'},r.status===401||r.status===403?r.status:502);
  const data=await r.json();if(data.ok!==true||data.preview!==true)throw Error('invalid_preview');
  const question=data.question==='financing'?'financing':null;
  const match=question?null:data.match??null;
  if(!question&&!match&&data.matches_count!==0)throw Error('invalid_preview');
  const reply=question?'Préférez-vous un entrepreneur qui offre du financement?':match?'Je vous recommande '+match.name+', l’entrepreneur le plus compatible avec votre projet.':'Je n’ai pas trouvé d’entrepreneur admissible pour votre projet pour le moment.';
  const choices=question?['Oui','Pas nécessaire','Peu importe'].map(label=>({label,value:label})):[];
  return json({question,match,reply,choices,audioTicket:env.ELEVENLABS_API_KEY?await issueSpeechTicket(reply,env.ELEVENLABS_API_KEY):null});
 }catch{return json({error:'matching_unavailable'},502);}
}

async function dynamicSpeech(request,env){
 if(!env.ELEVENLABS_API_KEY)return json({error:'voice_unavailable'},503);
 if(request.method!=='POST')return json({},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({},403);
 const raw=await request.text();if(raw.length>7000)return json({},413);
 let text,voice=MAUDE_VOICE_ID;try{const input=JSON.parse(raw);if(input.speaker==='mathilde')voice=MATHILDE_VOICE_ID;text=await readSpeechTicket(input.ticket,env.ELEVENLABS_API_KEY);}catch{}if(!text)return json({},403);
 try{
 const r=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+voice+'?output_format=mp3_44100_128',{method:'POST',headers:{'xi-api-key':env.ELEVENLABS_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({text,model_id:'eleven_multilingual_v2',voice_settings:{stability:.5,similarity_boost:.8,style:.15,use_speaker_boost:true}}),signal:AbortSignal.timeout(25000)});
 if(!r.ok)return json({error:'voice_unavailable'},502);
 return new Response(r.body,{headers:{'Content-Type':'audio/mpeg','X-Clara-Voice':voice,'Cache-Control':'no-store'}});
 }catch{return json({error:'voice_unavailable'},502);}
}

// The existing Maude transport speaks only the fixed broker questions here.
// Personal answers never leave the intake through this route.
async function brokerIntakePrompt(request,env){
 if(request.method!=='POST')return json({},405);
 const raw=await request.text();if(raw.length>512)return json({},413);
 let body;try{body=JSON.parse(raw);}catch{return json({},400);}
 if(!body||!['fr','en'].includes(body.lang))return json({},400);
 const reply=brokerPrompt(body.field,body.lang,body.intro===true);
 if(!reply)return json({},400);
 return json({reply,audioTicket:env.ELEVENLABS_API_KEY?await issueSpeechTicket(reply,env.ELEVENLABS_API_KEY):null});
}

async function transcribeClara(request,env,language='fra') {
 if(request.method!=='POST')return json({},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({},403);
 if(!env.ELEVENLABS_API_KEY)return json({},503);
 if(Number(request.headers.get('content-length'))>5000000)return json({},413);
 const data=await request.arrayBuffer();if(data.byteLength>5000000)return json({},413);
 const type=request.headers.get('content-type')?.split(';')[0];
 if(!['audio/webm','audio/mp4','audio/ogg','audio/wav'].includes(type))return json({},415);
 const form=new FormData();form.append('file',new Blob([data],{type}),'reply.'+({'audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav'}[type]||'webm'));
 form.append('model_id','scribe_v2');form.append('language_code',language);form.append('tag_audio_events','false');
 try {
 const r=await fetch('https://api.elevenlabs.io/v1/speech-to-text',{method:'POST',headers:{'xi-api-key':env.ELEVENLABS_API_KEY},body:form,signal:AbortSignal.timeout(45000)});
 if(!r.ok)return json({error:r.status===401||r.status===403?'transcription_permission':'transcription_unavailable'},r.status===401||r.status===403?403:502);
 const result=await r.json();return json({text:typeof result.text==='string'?result.text:''});
 }catch{return json({error:'transcription_unavailable'},502);}
}

const origins=new Set(['https://unpro.ca','https://www.unpro.ca','https://unpro.lovable.app','https://id-preview--ba1eabf3-fd1c-40fe-9856-3812a70f9869.lovable.app']);
const buckets=new Map();
Deno.serve(async(req)=>{
 const origin=req.headers.get('origin');
 if(!origins.has(origin))return json({error:'origin_not_allowed'},403);
 const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Expose-Headers':'X-Clara-Voice'};
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 let response;
 try{
 const url=new URL(req.url),route=url.searchParams.get('route');
 if(['bubble-popularity','popular-work'].includes(route))response=json({error:'unavailable'},503);
 else{
 const ip=req.headers.get('x-forwarded-for')||'unknown',now=Date.now();
 if(buckets.size>10000)for(const [key,b] of buckets)if(b.until<now)buckets.delete(key);
 const b=buckets.get(ip);if(b&&b.until>now&&b.count>=60)return new Response(JSON.stringify({error:'rate_limit'}),{status:429,headers:{...cors,'Content-Type':'application/json'}});
 buckets.set(ip,b&&b.until>now?{...b,count:b.count+1}:{count:1,until:now+60000});
 const env={ELEVENLABS_API_KEY:Deno.env.get('ELEVENLABS_API_KEY'),LOVABLE_API_KEY:Deno.env.get('LOVABLE_API_KEY'),SUPABASE_URL:Deno.env.get('SUPABASE_URL'),SUPABASE_ANON_KEY:Deno.env.get('SUPABASE_ANON_KEY')};
 const bytes=['GET','HEAD'].includes(req.method)?undefined:await req.arrayBuffer();
 if(bytes&&bytes.byteLength>5000000)throw Error('payload_too_large');
 const forwarded=new Request(origin+'/api/'+route,{method:req.method,headers:req.headers,body:bytes});
 if(route==='clara-turn')response=await claraTurn(forwarded,env);
 else if(route==='clara-match')response=await claraMatch(forwarded,env);
 else if(route==='clara-preview')response=await claraPreview(forwarded,env);
 else if(route==='broker-intake-prompt')response=await brokerIntakePrompt(forwarded,env);
 else if(route==='growth-turn'){
  if(req.method!=='POST')response=json({},405);
  else {response=await handleGrowthTurn(await forwarded.text());if(response.ok){const result=await response.json();response=json({...result,audioTicket:env.ELEVENLABS_API_KEY?await issueSpeechTicket(result.reply,env.ELEVENLABS_API_KEY):null});}}
 }
 else if(route==='clara-reply-audio')response=await dynamicSpeech(forwarded,env);
 else if(route==='clara-transcribe')response=await transcribeClara(forwarded,env);
 else if(route==='growth-transcribe')response=await transcribeClara(forwarded,env,url.searchParams.get('lang')==='en'?'eng':'fra');
 else if(route==='clara-speech'){
  if(req.method!=='POST')response=json({},405);
  else {const raw=await forwarded.text(); const input=raw.length<=120?JSON.parse(raw):{};let key=input.key;
   const lines=typeof key==="string"&&key.startsWith("paint-")?campaignLines:maudeLines;
   if(typeof key==="string"&&/^paint-start-(en|fr)-/.test(key)&&!Object.hasOwn(campaignLines,key))key=key.slice(0,15);
   if(!Object.hasOwn(lines,key))response=json({},400);
   else {const ticket=await issueSpeechTicket(lines[key],env.ELEVENLABS_API_KEY); response=await dynamicSpeech(new Request(origin+'/api/clara-reply-audio',{method:'POST',headers:{'origin':origin,'Content-Type':'application/json'},body:JSON.stringify({ticket,speaker:input.speaker})}),env);}
  }
 }else response=json({},404);
 }
 }catch{response=json({error:'service_unavailable'},503);}
 const headers=new Headers(response.headers);for(const [key,value] of Object.entries(cors))headers.set(key,value);
 return new Response(response.body,{status:response.status,headers});
});
