// Unified conversation controller: voice, text and choices share the same turn.
let dialogue={history:[],facts:{},reply:'Quels travaux avez-vous en tête?',choices:[{label:'Isoler',value:'Isoler'},{label:'Inspection de toiture',value:'Inspection de toiture'},{label:'Faire peindre',value:'Faire peindre'},{label:'Une fuite',value:'Une fuite'}],ready:false};
let dialogueUndo=[];
let turnController=null,turnVersion=0,lastAudioTicket=null;
try{const saved=JSON.parse(sessionStorage.getItem('clara-dialogue-v1')||'null');if(saved&&Array.isArray(saved.history)&&saved.facts)dialogue=saved;}catch{}
// Revalidate a saved result before displaying a contractor or score.
if(dialogue.ready&&dialogue.completion!=='saved-no-match'){dialogue.reply='Votre projet est conservé. Reprenons la recherche du meilleur entrepreneur.';dialogue.choices=[{label:'Reprendre ma recherche',value:'Reprendre ma recherche'}];}
// Keep only the current server-issued ticket. This local check avoids expired
// requests; the gateway still verifies its signature and expiry before speech.
function currentReplyAudioTicket(ticket){
 try{const data=JSON.parse(ticket?.payload);return typeof ticket.signature==='string'&&data.text===dialogue.reply&&Number.isFinite(data.expires)&&data.expires>Date.now()?ticket:null;}catch{return null;}
}
try{lastAudioTicket=currentReplyAudioTicket(JSON.parse(sessionStorage.getItem('clara-reply-audio-v1')||'null'));}catch{}
function saveReplyAudioTicket(){
 lastAudioTicket=currentReplyAudioTicket(lastAudioTicket);
 try{if(lastAudioTicket)sessionStorage.setItem('clara-reply-audio-v1',JSON.stringify(lastAudioTicket));else sessionStorage.removeItem('clara-reply-audio-v1');}catch{}
}
// No result or a technical failure never ends the conversation: Clara says so
// plainly and opens the existing callback request. Nothing is sent without a tap.
const CLARA_CALLBACK_COPY={
 none:{fr:'Je n’ai pas trouvé d’entrepreneurs disponibles en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !',en:'I couldn’t find any available contractors right now. I’ll take your contact details and someone will call you back shortly!'},
 tech:{fr:'Nous éprouvons une difficulté technique en ce moment. Je prends vos coordonnées et quelqu’un vous rappelle sous peu !',en:'We’re having a technical problem right now. I’ll take your contact details and someone will call you back shortly!'}
};
function offerClaraCallback(kind,choices=[],leadId=null){
 dialogue.ready=false;dialogue.completion='callback';dialogue.callbackKind=kind==='tech'?'tech':'none';dialogue.callbackLead=leadId||null;
 dialogue.reply=CLARA_CALLBACK_COPY[dialogue.callbackKind][window.claraCampaignEnglish?'en':'fr'];dialogue.choices=choices;dialogue.finalQuestion=null;
}
function claraDeadline(promise,ms){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms);})]).finally(()=>clearTimeout(timer));}
function saveDialogue(){try{sessionStorage.setItem('clara-dialogue-v1',JSON.stringify(dialogue));}catch{}}
function selectedProfileContext(){if(get('publicProfile').hidden)return null;const actions=actionsByProfile[lastProfile]||{};return {name:get('publicName').textContent,isDemo:Object.keys(actions).length===0,availableActions:[...Object.keys(actions),'back','continueUNPRO']};}
function syncDialogueFilters(){
 if(window.bubbleView==='home' && get('publicProfile').hidden){homeownerSearch=!!(service.value||city.value||budget.value||delay.value);step=-2;map.hidden=false;render();return;}
 const f=dialogue.facts;window.renoProjectConstraints=normalize([f.surface,f.material,f.problem].filter(Boolean).join(' '));const labels=[['isol','insulation'],['toit','roof'],['plomb','plumb'],['peint','paint'],['thermopompe','heat'],['cloture','fence'],['abri','shelter']];
 const trade=labels.findIndex(words=>words.some(word=>normalize(f.service||'').includes(word)));service.value=trade>=0?String(trade):'';
 const area=cities.findIndex(name=>normalize(name)===normalize(f.city||''));city.value=area>=0?String(area):'';
 budget.value='';delay.value='';catAnswer=null;homeownerSearch=true;
 // These bubbles remain the existing prototype catalog, never verified matches.
 step=dialogue.ready?5:-2;map.hidden=!dialogue.ready||!get('publicProfile').hidden;render();get('legend').hidden=map.hidden;
}
function paintDialogue(){
 get('bubblePage').classList.toggle('is-home',window.bubbleView==='home');
 get('question').textContent=dialogue.reply;get('answers').replaceChildren();
 get('answers').classList.remove('is-selecting');get('answers').removeAttribute('aria-busy');
 get('bubblePage').classList.toggle('has-results',dialogue.ready);
 // Keep the readable question fully opaque; only the glass shell moves.
 if(window.renoRecommendation?.status==='matched')get('writeAnswer').open=false;
 else if(!dialogue.choices.length&&window.renoRecommendation?.status!=='loading')get('writeAnswer').open=true;
 for(const [i,c] of dialogue.choices.entries()){
 if(c.value==='callPro'||/^(?:appeler|demander une soumission)/i.test(c.label))continue;
 const b=document.createElement('button');b.type='button';b.className='answer-orb';b.style.setProperty('--i',i);b.textContent=c.label;b.setAttribute('data-intent',/^(back|retour|revenir)/i.test(c.value+' '+c.label)?'back':'choice');
 b.onclick=()=>{
 if(turnController)return;
 if(['bookPro','quotePro','callPro'].includes(c.value)){if(selectedProfileContext()?.availableActions.includes(c.value)){profileRequest(c.value);}else runClaraTurn(c.label);return;}
 if(c.value==='newRequest'){filters.reset();return;}
 if(['accountLogin','accountCreate'].includes(c.value)){window.renoAccountChoice(c.value==='accountCreate');return;}
 if(c.value==='matchAddress'){window.openAddressGate();return;}
 if(c.value==='back'){location.hash='bubbles';return;}
 if(c.value==='continueUNPRO'){location.assign(claraHandoffUrl());return;}
 // Keep the selection in its own slot, clear of Clara's transcript.
 const box=get('answers');
 b.classList.add('is-chosen');box.classList.add('is-selecting');box.setAttribute('aria-busy','true');selectionTone();runClaraTurn(c.label);
 };get('answers').append(b);
 }
 get('answerTrail').replaceChildren();get('answerTrail').hidden=false;
 for(const [key,value] of Object.entries(dialogue.facts)){if(!['service','city','timing','budget'].includes(key))continue;if(value===null||value===false||value===true||!String(value).trim())continue;const b=document.createElement('button');b.type='button';b.textContent=String(value);b.onclick=()=>{get('writeAnswer').open=true;get('answer').value='Je veux corriger : '+value+'. ';get('answer').focus();};get('answerTrail').append(b);}
 get('popularQueries').hidden=true;get('projectProgress').hidden=true;get('previousQuestion').hidden=false;get('previousQuestion').disabled=!dialogueUndo.length;
}
function stopVoiceCapture(){if(recording){recording.discard=true;recording.stop();}if(currentRecognition){const rec=currentRecognition;currentRecognition=null;try{rec.abort();}catch{}}stopClaraSpeech();}
async function playReply(ticket){
 if(!spoken||window.claraVoicePaused||document.hidden)return;if(!ticket){if(fixedClaraSpeechKey(dialogue.reply))return speakClara(dialogue.reply,window.renoRecommendation?.status==='matched'?undefined:listen);if(window.renoRecommendation?.status!=='matched')window.resumeClaraListening?.();return;}stopClaraSpeech();const controller=new AbortController();maudeRequest=controller;const token={};currentLine=token;
 get('voiceLabel').textContent='Clara prépare sa réponse…';
 try{const blob=await requestClaraAudio('/api/reno-bulles/clara-reply-audio',{ticket},controller);if(currentLine!==token)return;
 await playClaraAudio(blob,controller,token,()=>{introduced=true;});
 if(currentLine===token){currentLine=null;maudeAudio=null;maudeRequest=null;crystalState('idle');if(window.renoRecommendation?.status!=='matched'&&(dialogue.choices.length||dialogue.reply.includes('?'))&&!document.hidden&&!window.claraVoicePaused)listen();}
 }catch(e){if(currentLine!==token)return;currentLine=null;maudeAudio=null;maudeRequest=null;crystalState('idle');if(e.name!=='AbortError'){introduced=false;get('feedback').textContent='La voix est momentanément indisponible. Touchez Démarrer Clara pour réessayer, ou répondez par écrit.';}}
}
function resumeClaraQuestion(){
 if(window.claraVoicePaused||document.hidden)return;
 spoken=true;
 if(retryClaraSpeech())return;
 const ticket=currentReplyAudioTicket(lastAudioTicket);
 if(ticket)return playReply(ticket);
 if(dialogue.wallPrompt)return window.speakCampaignPrompt('walls',dialogue.wallPrompt==='en');
 if(dialogue.paintingEntry){
  const {step,en,city}=dialogue.paintingEntry;
  return window.speakCampaignPrompt(step==='scope'?'scope':'start',en,city);
 }
 if(dialogue.choices.some(c=>c.value==='accountLogin'))return window.speakCampaignPrompt('account',window.claraCampaignEnglish);
 if(fixedClaraSpeechKey(dialogue.reply))return speakClara(dialogue.reply,listen);
 // Older conversations have no valid ticket. Welcome the visitor aloud while
 // preserving the question, choices and facts; never invent a new user turn.
 return introduce(true);
}
// The campaign city is a hint. Only a selected property can confirm location.
function paintingStep(message){
 const f=dialogue.facts;
 // Keep the confirmed interior project when a wall-condition choice completes it.
 if(dialogue.wallPrompt&&home?.propertyId&&home.confirmedLocation&&f.confirmedLocation&&f.city&&f.timing&&f.projectScope&&
    dialogue.choices.some(c=>normalize(c.label)===normalize(message))){
  return {facts:{...f,surfaceCondition:message},ready:true,reply:'',choices:[],audioTicket:null};
 }
 if(home?.propertyId&&home.confirmedLocation&&f.confirmedLocation&&f.city&&f.timing&&f.projectScope&&
    /peint|paint/i.test(f.service||'')&&/^(interieur|interior)$/.test(normalize(f.paintingLocation||''))&&
    /mur|surface|wall|condition|état/i.test(dialogue.reply)&&
    /^(?:(?:murs?|surfaces?) (?:en )?bon etat|bon etat|(?:walls? in )?good (?:condition|shape))$/.test(normalize(message).trim())){
  return {facts:{...f,surfaceCondition:message},ready:true,reply:'',choices:[],audioTicket:null};
 }
 const ctx=dialogue.paintingEntry;
 if(!ctx)return null;
 const answer=dialogue.choices.find(c=>normalize(message).includes(normalize(c.label)));
 if(!answer)return null;
 const facts={...dialogue.facts};
 if(ctx.step==='scope')facts.projectScope=answer.label;
 else facts.timing=answer.label;
 if(!facts.projectScope){
  const labels=ctx.en?['The whole house','A few rooms']:['Toute la maison','Quelques pièces'];
  return {facts,paintingEntry:{...ctx,step:'scope'},reply:ctx.en?'Is it for the whole house or a few rooms?':'C’est pour toute la maison ou quelques pièces?',choices:labels.map(label=>({label,value:label})),ready:false};
 }
 return {facts,reply:'',choices:[],ready:false,propertyStep:true};
}
function asksForCity(data){
 const q=normalize(data.reply||'');
 return /\b(ville|municipalite|localite|secteur|code postal|city|town|municipality|postal code|zip code)\b/.test(q)||
  /(?:confirm|situ[eé]|localis|located|residence|propriete|property|home)/.test(q)&&
  (/ailleurs|elsewhere|another city/.test(normalize(data.choices.map(c=>c.label).join(' ')))||
   !!data.facts?.city&&q.includes(normalize(data.facts.city)));
}
function paintWallQuestion(en){
 const f=dialogue.facts;
 if(!home?.propertyId||!home.confirmedLocation||!f.confirmedLocation||!f.city||!f.timing||!f.projectScope||
    !/peint|paint/i.test(f.service||'')||!/^(interieur|interior)$/.test(normalize(f.paintingLocation||''))||f.surfaceCondition)return null;
 const reply=en?'What condition are your walls in?':'Dans quel état sont vos murs?';
 const labels=en?['Walls in good condition','Minor repairs needed','Major repairs needed']:['Murs en bon état','Réparations mineures','Réparations importantes'];
 return {wallPrompt:en?'en':'fr',reply,choices:labels.map(label=>({label,value:label})),facts:{...f},ready:false};
}
async function runClaraTurn(message,propertyConfirmed=false){
 if(window.renoEntryReady===false||turnController||!message?.trim())return;spoken=!window.claraVoicePaused;window.renoRecommendation=null;window.bubbleView='search';dockCurrent('search');stopVoiceCapture();const version=++turnVersion;turnController=new AbortController();
 get('transcript').hidden=message==='Je consulte cette fiche. Guidez-moi pour la suite.';get('transcript').textContent=get('transcript').hidden?'':(window.claraCampaignEnglish?'You · ':'Vous · ')+message;get('feedback').textContent='Clara réfléchit…';get('voice').disabled=true;
 get('answers').querySelectorAll('button').forEach(b=>b.disabled=true);
 const transitionDone=new Promise(resolve=>setTimeout(resolve,reduced.matches?0:560));
 try{
 const financeText=normalize(message).replace(/[.!?]+$/,'').trim();
 const finance=dialogue.finalQuestion==='financing'?({'oui':'yes','pas necessaire':'not_needed','non':'not_needed','peu importe':'indifferent'}[financeText]||null):null;
 const stepData=(propertyConfirmed===true&&paintWallQuestion(window.claraCampaignEnglish))||paintingStep(message);
 let data,turnDeadline;
 if(stepData)data=stepData;
 else if(finance){data={reply:dialogue.reply,choices:[],facts:{...dialogue.facts,financingPreference:finance},ready:true,audioTicket:null};}
 else{
 const controller=turnController;turnDeadline=setTimeout(()=>controller.abort(),30000);
 let r;try{r=await fetch('/api/reno-bulles/clara-turn',{method:'POST',headers:{'Content-Type':'application/json'},signal:turnController.signal,body:JSON.stringify({message,history:dialogue.history.slice(-20),state:{facts:dialogue.facts,knownHome:home?{city:home.city,propertyId:home.propertyId||null,confirmedLocation:home.confirmedLocation===true}:null,currentQuestion:dialogue.reply,selectedProfile:selectedProfileContext(),availableProfiles:[]}})});
 if(!r.ok)throw Error(r.status===429?'rate':'service');data=await r.json();}finally{clearTimeout(turnDeadline);}if(version!==turnVersion)return;
 }
 // Older server revisions can emit a generic question after a complete paint intake.
 // This only starts the canonical match flow, never supplies or ranks a contractor.
 if(get('publicProfile').hidden&&!message.includes('?')&&/peint|paint/i.test(data.facts?.service||'')&&
    /quel est votre besoin|quel probl[eè]me souhaitez.vous r[eé]gler|what (?:is|are) your (?:need|needs)/i.test(data.reply)){
  const f=data.facts,known=normalize([f.service,f.problem,f.surface,f.area].filter(Boolean).join(' '));
  const paintingLocation=f.paintingLocation||(/interieur|exterieur|interior|exterior/.test(known)?known:null);
  const projectScope=f.projectScope||(/piece|toute (?:la )?maison|chambre|salon|room|whole house/.test(known)?known:null);
  if(paintingLocation&&projectScope&&f.timing&&f.confirmedLocation===true&&(f.city||f.address)){
   data.ready=true;data.reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';data.choices=[];data.audioTicket=null;
  }else if(paintingLocation&&projectScope&&!f.timing){
   data.ready=false;data.reply=MAUDE_LINES['3'];data.choices=['Dès que possible','Dans les prochains mois','L’année prochaine','Peu importe'].map(label=>({label,value:label}));data.audioTicket=null;
  }
 }
 // Guard older server revisions too: visit slots never block qualification.
 if(get('publicProfile').hidden&&/matin|après.midi|moment.*(?:inspection|visite|rendez.vous)|disponibilit|horaire|le soir|fin de semaine/i.test(data.reply+' '+data.choices.map(c=>c.label).join(' '))){
  const f=data.facts;
  if(f.service&&f.city&&(f.problem||f.surface||f.area||f.material)){
   data.ready=!!f.timing;data.reply=data.ready?'Je cherche l’entrepreneur le plus compatible avec votre projet.':'Quand souhaitez-vous réaliser les travaux?';
   data.choices=data.ready?[]:['Dès que possible','Dans les prochains mois','L’année prochaine','Peu importe'].map(label=>({label,value:label}));data.audioTicket=null;
  }
 }

 if(!data.ready && /\b(secteur|quartier|arrondissement|neighbou?rhood|district|borough)\b/i.test(data.reply||'') &&
    (data.facts?.city||dialogue.facts?.city||home?.city)){
  const f={...dialogue.facts,...data.facts};
  f.city=f.city||dialogue.facts.city||home.city;
  const en=window.claraCampaignEnglish;
  data.facts=f;data.audioTicket=null;data.choices=[];
  if(!home?.propertyId||!home.confirmedLocation||normalize(home.city)!==normalize(f.city))data.propertyStep=true;
  else {
   f.confirmedLocation=true;
   const paint=/peint|paint/i.test(f.service||'');
   const ask=(fr,english,labels=[])=>{data.reply=en?english:fr;data.choices=labels.map(label=>({label,value:label}));};
   if(!f.service)ask('Quels travaux souhaitez-vous réaliser?','What work do you need?');
   else if(!f.timing)ask('Quand souhaitez-vous réaliser les travaux?','When do you need the work done?');
   else if(paint&&!f.paintingLocation)ask('Peinture intérieure ou extérieure?','Interior or exterior painting?',en?['Interior','Exterior']:['Intérieur','Extérieur']);
   else if(!f.projectScope&&(paint||!(f.problem||f.surface||f.area)))ask('Quels travaux faut-il prévoir?','What should the project include?');
   else if(paint&&/interieur|interior/.test(normalize(f.paintingLocation))&&!f.surfaceCondition){
    data.wallPrompt=en?'en':'fr';
    ask('Dans quel état sont vos murs?','What condition are your walls in?',en?['Walls in good condition','Minor repairs needed','Major repairs needed']:['Murs en bon état','Réparations mineures','Réparations importantes']);
   }else {data.ready=true;data.reply=en?'Finding a contractor…':'Je cherche un entrepreneur…';}
  }
 }
 const campaign=!!window.frameElement?.getAttribute('data-entry');
 if((campaign||dialogue.choices?.some(c=>['accountLogin','accountCreate'].includes(c.value))) && !data.ready && asksForCity(data)){
  if(home?.propertyId&&home.confirmedLocation&&home.city){
   data.facts={...dialogue.facts,...data.facts,city:home.city,confirmedLocation:true};
   data.ready=!!(data.facts.service&&data.facts.timing&&data.facts.projectScope);
  }
  if(!data.ready&&!home?.propertyId)data.propertyStep=true;
  data.audioTicket=null;
 }
 if(data.propertyStep){
  data.reply='Pour quelle propriété souhaitez-vous ces travaux?';
  data.choices=[{label:'Choisir ma propriété',value:'matchAddress'}];
  data.audioTicket=null;
 }
 dialogueUndo.push(structuredClone(dialogue));if(dialogueUndo.length>20)dialogueUndo.shift();
 dialogue={wallPrompt:data.wallPrompt,paintingEntry:data.paintingEntry,history:[...dialogue.history,{role:'user',content:message},{role:'assistant',content:data.reply}].slice(-20),facts:data.facts,reply:data.reply,choices:data.choices,ready:data.ready===true};
 await transitionDone;if(version!==turnVersion)return;
 if(window.frameElement?.getAttribute("data-entry")===message)window.parent.dispatchEvent(new Event('unpro:clara-reply'));
 lastAudioTicket=data.audioTicket;
 if(dialogue.ready){
  dialogue.reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';dialogue.choices=[];
  window.renoRecommendation={status:'loading'};syncDialogueFilters();paintDialogue();
  let recommendation;
  // A late answer after the deadline is ignored; a trade Clara cannot match yet is a real « no result ».
  try{recommendation=await claraDeadline(window.requestRenoMatch(dialogue.facts),45000);}catch(e){recommendation=e?.message==='unsupported_category'?{status:'empty',match:null,reply:''}:{status:'error',reply:''};}
  if(version!==turnVersion)return;
  window.renoRecommendation=recommendation;dialogue.reply=recommendation.reply;
  dialogue.finalQuestion=recommendation.question||null;
  if(recommendation.status==='question'){dialogue.ready=false;window.renoRecommendation=null;}
  dialogue.choices=recommendation.status==='question'?recommendation.choices:recommendation.status==='address'?[{label:'Choisir ma propriété',value:'matchAddress'}]:recommendation.status==='error'?[{label:'Réessayer la recherche',value:'Réessayer la recherche'}]:[];
  if(recommendation.status==='empty'||recommendation.status==='error'){
   const en=window.claraCampaignEnglish,error=recommendation.status==='error';
   offerClaraCallback(error?'tech':'none',error?[{label:en?'Try again':'Réessayer la recherche',value:'Réessayer la recherche'}]
    :[{label:en?'Check property':'Vérifier la propriété',value:'matchAddress'},{label:en?'New search':'Nouvelle recherche',value:'newRequest'}],recommendation.leadId);
   recommendation.audioTicket=null;
  }
  dialogue.history[dialogue.history.length-1]={role:'assistant',content:dialogue.reply};
  lastAudioTicket=recommendation.audioTicket||null;
 }
 const needsAddress=data.propertyStep||window.renoRecommendation?.status==='address'||(!dialogue.ready&&/adresse (?:complète|exacte|des travaux|de la propriété|du projet)|(?:votre|your|property|project) (?:adresse|address)|choisir ma propriété/i.test(dialogue.reply));
 const account=needsAddress&&window.campaignAccountPrompt?.();
 if(account){
  dialogue.reply=account.reply;dialogue.choices=account.choices;dialogue.ready=false;
  dialogue.history[dialogue.history.length-1]={role:'assistant',content:account.reply};
  lastAudioTicket=null;window.renoRecommendation=null;
 }
 saveReplyAudioTicket();saveDialogue();syncDialogueFilters();recordWork();paintDialogue();get('feedback').textContent='';get('answer').value='';
 window.renoFunnel?.(account?'account_prompt':needsAddress?'property_prompt':window.renoRecommendation?.status?'match_'+window.renoRecommendation.status:'answer');
 turnController=null;get('voice').disabled=false;
 if(data.wallPrompt)window.speakCampaignPrompt('walls',data.wallPrompt==='en');
 else if(account)window.speakCampaignPrompt('account',account.en);
 else if(campaign&&needsAddress&&!home?.propertyId){void window.speakCampaignPrompt('property',window.claraCampaignEnglish);await window.openAddressGate();}
 else if(data.paintingEntry)window.speakCampaignPrompt('scope',data.paintingEntry.en);
 else if(dialogue.completion!=='callback')await playReply(lastAudioTicket);
 }catch(e){if(version!==turnVersion)return;window.renoFunnel?.('turn_error',{code:e.message==='rate'?'rate':'unavailable'});if(e.message!=='rate'){window.renoRecommendation=null;offerClaraCallback('tech',dialogue.choices||[]);saveDialogue();syncDialogueFilters();}
 paintDialogue();get('answer').value=message;get('writeAnswer').open=true;get('feedback').textContent=e.message==='rate'?'Clara a besoin d’un instant. Votre réponse est conservée.':'Votre réponse est conservée : vous pouvez réessayer.';}
 finally{if(version===turnVersion){turnController=null;get('voice').disabled=false;}}
}
function dispatchClaraAnswer(text){
 if(dialogue.completion==='saved-no-match'&&/^(oui|oui merci|nouvelle demande|nouvelle recherche|reinitialiser)[.! ]*$/i.test(normalize(text))){filters.reset();return;}
 const selected=dialogue.choices.find(c=>normalize(c.label).replace(/[.!?]/g,'')===normalize(text).replace(/[.!?]/g,''));
 const action=selected?.value;
 if(['bookPro','quotePro','callPro'].includes(action) && selectedProfileContext()?.availableActions.includes(action)){profileRequest(action);return;}
 if(action==='newRequest'){filters.reset();return;}
 if(['accountLogin','accountCreate'].includes(action)){window.renoAccountChoice(action==='accountCreate');return;}
 if(action==='matchAddress'){window.openAddressGate();return;}
 if(action==='back'){location.hash='bubbles';return;}
 if(action==='continueUNPRO'){location.assign(claraHandoffUrl());return;}
 if(!get('publicProfile').hidden && /^(appeler|prendre rendez.vous|demander une soumission)$/i.test(text)){guideFollowup(text);return;}
 runClaraTurn(text);
}
submitClaraAnswer=function(){const text=get('answer').value.trim();if(text)dispatchClaraAnswer(text);};
ask=function(){if(!get('publicProfile').hidden){showProfileGuide(false);return;}syncDialogueFilters();paintDialogue();};
claraHandoffUrl=function(){return 'https://unpro.ca/conversation';};
get('voice').onclick=()=>{if(window.renoEntryReady===false)return;if(window.claraVoicePaused){get('writeAnswer').open=true;return;}window.cancelClaraIntro?.();window.setClaraVoicePaused?.(false);if(currentRecognition){currentRecognition.stop();return;}if(recording){recording.stop();return;}if(turnController||transcribing||openingMicrophone)return;spoken=true;if(retryClaraSpeech())return;if(currentLine)return;setBubbleView('search');if(!introduced){resumeClaraQuestion();return;}listen();};
get('voiceLabel').textContent='Parler à Clara';
filters.addEventListener('reset',()=>{window.setClaraVoicePaused?.(false);window.cancelClaraIntro?.();window.renoRecommendation=null;lastAudioTicket=null;saveReplyAudioTicket();recentWorkVersion++;dialogueUndo=[];window.bubbleView='search';dockCurrent('search');turnVersion++;turnController?.abort();turnController=null;stopVoiceCapture();dialogue={history:[],facts:{},reply:'Quels travaux avez-vous en tête?',choices:[{label:'Isoler',value:'Isoler'},{label:'Inspection de toiture',value:'Inspection de toiture'},{label:'Faire peindre',value:'Faire peindre'}],ready:false};saveDialogue();requestAnimationFrame(()=>{syncDialogueFilters();paintDialogue();loadRecentWork();get('voice').disabled=false;dialogue.reply=MAUDE_LINES.intro;saveDialogue();paintDialogue();introduce(true);});});
syncDialogueFilters();if(city.value==='' && home?.city)city.value=String(cities.indexOf(home.city));window.bubbleView=dialogue.history.length?'search':'home';syncDialogueFilters();paintDialogue();map.before(get('mapOptions'));

markFeatured();
restoreShare();
showPage();
ask();
syncMotion();
// address-gate schedules one startup attempt; blocked playback waits for a gesture.

const workSolutionLabels=['Isoler','Réparer ma toiture','Réparer une fuite','Faire peindre','Chauffer ou climatiser','Installer une clôture','Installer un abri'];
let recentWorkVersion=0;
async function loadRecentWork(){
 if(dialogue.history.length || window.bubbleView!=='search')return;
 const version=++recentWorkVersion;
 const zoneName=dialogue.facts.city || home?.city || '';
 const zone=cities.indexOf(zoneName);
 const label=get('popularQueries');label.hidden=true;
 label.textContent='Demandes récentes · 7 derniers jours'+(zone>=0?' · '+cities[zone]:'');
 try{
  const response=await fetch('/api/reno-bulles/popular-work?zone='+(zone>=0?zone:''));
  if(!response.ok)throw Error('unavailable');
  const rows=await response.json();
  if(version!==recentWorkVersion || dialogue.history.length || window.bubbleView!=='search')return;
  const valid=Array.isArray(rows)?rows.filter(r=>trades[Number(r.id)]&&Number(r.total)>0).slice(0,5):[];
  if(valid.length){dialogue.choices=valid.map(r=>({label:workSolutionLabels[Number(r.id)],value:workSolutionLabels[Number(r.id)]}));label.textContent='Top '+valid.length+' · 7 derniers jours'+(zone>=0?' · '+cities[zone]:' · Toutes les zones');}
  else{dialogue.choices=defaultWorkChoices();label.textContent='Pas encore de demandes récentes'+(zone>=0?' à '+cities[zone]:'')+' · Quelques idées';}
  paintDialogue();
 }catch{if(version===recentWorkVersion && !dialogue.history.length && window.bubbleView==='search'){dialogue.choices=defaultWorkChoices();label.textContent='Quelques idées de travaux';paintDialogue();}}
}
function defaultWorkChoices(){return ['Isoler','Inspection de toiture','Faire peindre','Une fuite','Thermopompe'].map(label=>({label,value:label}));}
let homeFilterSnapshot=null;
function setBubbleView(view){
 if(window.bubbleView==='home')homeFilterSnapshot=[service.value,city.value,budget.value,delay.value];
 if(view==='home' && !dialogue.history.length && homeFilterSnapshot){[service.value,city.value,budget.value,delay.value]=homeFilterSnapshot;}
 window.bubbleView=view;turnVersion++;turnController?.abort();turnController=null;get('voice').disabled=false;stopVoiceCapture();
 if(!get('publicProfile').hidden)location.hash='bubbles';
 syncDialogueFilters();paintDialogue();dockCurrent(view);
 if(view==='search')loadRecentWork();
 get('bubblePage').scrollIntoView({block:'start'});
}

get('previousQuestion').onclick=()=>{
 if(!dialogueUndo.length)return;
 turnVersion++;turnController?.abort();turnController=null;stopVoiceCapture();get('voice').disabled=false;
 window.renoRecommendation=null;dialogue=dialogueUndo.pop();lastAudioTicket=null;saveReplyAudioTicket();saveDialogue();syncDialogueFilters();paintDialogue();get('transcript').hidden=true;get('feedback').textContent='';
};

