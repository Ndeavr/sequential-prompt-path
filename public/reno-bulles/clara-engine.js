// Unified conversation controller: voice, text and choices share the same turn.
let dialogue={history:[],facts:{},reply:'Quels travaux avez-vous en tête?',choices:[{label:'Isoler',value:'Isoler'},{label:'Inspection de toiture',value:'Inspection de toiture'},{label:'Faire peindre',value:'Faire peindre'},{label:'Une fuite',value:'Une fuite'}],ready:false};
let dialogueUndo=[];
let turnController=null,turnVersion=0,lastAudioTicket=null;
try{const saved=JSON.parse(sessionStorage.getItem('clara-dialogue-v1')||'null');if(saved&&Array.isArray(saved.history)&&saved.facts)dialogue=saved;}catch{}
// Revalidate a saved result before displaying a contractor or score.
if(dialogue.ready&&dialogue.completion!=='saved-no-match'){dialogue.reply='Votre projet est conservé. Reprenons la recherche du meilleur entrepreneur.';dialogue.choices=[{label:'Reprendre ma recherche',value:'retryMatch'}];}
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
 if(!reduced.matches)get('question').animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:320});
 if(!dialogue.choices.length)get('writeAnswer').open=true;
 for(const [i,c] of dialogue.choices.entries()){
 const b=document.createElement('button');b.type='button';b.className='answer-orb';b.style.setProperty('--i',i);b.textContent=c.label;b.setAttribute('data-intent',/^(back|retour|revenir)/i.test(c.value+' '+c.label)?'back':'choice');
 b.onclick=()=>{
 if(turnController)return;
 if(['bookPro','quotePro','callPro'].includes(c.value)){if(selectedProfileContext()?.availableActions.includes(c.value)){profileRequest(c.value);}else runClaraTurn(c.label);return;}
 if(c.value==='newRequest'){filters.reset();return;}
 if(c.value==='matchAddress'){window.openAddressGate();return;}
 if(c.value==='retryMatch'){window.resumeRenoSearch();return;}
 if(c.value==='back'){location.hash='bubbles';return;}
 if(c.value==='continueUNPRO'){location.assign(claraHandoffUrl());return;}
 const box=get('answers'),a=b.getBoundingClientRect(),r=box.getBoundingClientRect();
 b.style.setProperty('--gather-x',(r.left+r.width/2-a.left-a.width/2)+'px');b.style.setProperty('--gather-y',(r.top+r.height/2-a.top-a.height/2)+'px');
 b.classList.add('is-chosen');box.classList.add('is-selecting');box.setAttribute('aria-busy','true');selectionTone();runClaraTurn(c.label);
 };get('answers').append(b);
 }
 get('answerTrail').replaceChildren();get('answerTrail').hidden=false;
 for(const [key,value] of Object.entries(dialogue.facts)){if(!['service','city','timing','budget'].includes(key))continue;if(value===null||value===false||value===true||!String(value).trim())continue;const b=document.createElement('button');b.type='button';b.textContent=String(value);b.onclick=()=>{get('writeAnswer').open=true;get('answer').value='Je veux corriger : '+value+'. ';get('answer').focus();};get('answerTrail').append(b);}
 get('popularQueries').hidden=true;get('projectProgress').hidden=true;get('previousQuestion').hidden=false;get('previousQuestion').disabled=!dialogueUndo.length;
}
function stopVoiceCapture(){if(recording){recording.discard=true;recording.stop();}if(currentRecognition){const rec=currentRecognition;currentRecognition=null;try{rec.abort();}catch{}}stopClaraSpeech();}
async function playReply(ticket){
 if(!spoken||window.claraVoicePaused)return;if(!ticket){window.resumeClaraListening?.();return;}stopClaraSpeech();const controller=new AbortController();maudeRequest=controller;const token={};currentLine=token;
 get('voiceLabel').textContent='Clara prépare sa réponse…';
 try{const r=await fetch('/api/reno-bulles/clara-reply-audio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket}),signal:controller.signal});if(!r.ok)throw Error('audio');const blob=await r.blob();if(currentLine!==token)return;
 const url=URL.createObjectURL(blob);const audio=new Audio(url);maudeAudio=audio;
 try{await new Promise((resolve,reject)=>{controller.signal.addEventListener('abort',()=>{audio.pause();reject(new DOMException('Aborted','AbortError'));},{once:true});audio.onplaying=()=>{introduced=true;crystalState('speaking');};audio.onended=resolve;audio.onerror=reject;audio.play().catch(reject);});}finally{URL.revokeObjectURL(url);}
 if(currentLine===token){currentLine=null;maudeAudio=null;crystalState('idle');if((dialogue.choices.length||dialogue.reply.includes('?'))&&!document.hidden)listen();}
 }catch(e){if(currentLine!==token)return;currentLine=null;crystalState('idle');if(e.name==='NotAllowedError'){get('feedback').textContent='Touchez le micro pour activer la conversation.';}else if(e.name!=='AbortError'){get('feedback').textContent='La réponse est affichée. Je vous écoute.';window.resumeClaraListening?.();}}
}
async function finishRenoMatch(version){
  dialogue.reply='Je cherche l’entrepreneur le plus compatible avec votre projet.';dialogue.choices=[];
  window.renoRecommendation={status:'loading'};syncDialogueFilters();paintDialogue();
  let recommendation;
  try{recommendation=await window.requestRenoMatch(dialogue.facts);}catch{recommendation={status:'error',reply:'La recherche est momentanément indisponible. Votre projet est conservé.'};}
  if(version!==turnVersion)return false;
  window.renoRecommendation=recommendation;dialogue.reply=recommendation.reply;
  dialogue.finalQuestion=recommendation.question||null;
  if(recommendation.status==='question'){dialogue.ready=false;window.renoRecommendation=null;}
  dialogue.choices=recommendation.status==='question'?recommendation.choices:recommendation.status==='address'?[{label:'Choisir ma propriété',value:'matchAddress'}]:recommendation.status==='error'?[{label:'Réessayer la recherche',value:'retryMatch'}]:[];
  if(recommendation.status==='empty'&&recommendation.leadId){dialogue.completion='saved-no-match';dialogue.reply='Votre projet est conservé. Voulez-vous présenter une nouvelle demande? Bonne fin de semaine!';dialogue.choices=[{label:'Présenter une nouvelle demande',value:'newRequest'}];recommendation.audioTicket=null;}
  if(dialogue.history.at(-1)?.role==='assistant')dialogue.history[dialogue.history.length-1]={role:'assistant',content:dialogue.reply};
  lastAudioTicket=recommendation.audioTicket||null;
 return true;
}
// An address confirmation is deterministic. Preserve the user's answers and
// retry only the matching phase, rather than asking Clara to interpret them again.
window.resumeRenoSearch=async function(){
 const shouldMatch=dialogue.ready||dialogue.finalQuestion==='financing'||dialogue.choices.some(c=>c.value==='matchAddress'||c.value==='retryMatch');
 turnVersion++;turnController?.abort();turnController=null;stopVoiceCapture();
 window.renoRecommendation=null;window.bubbleView='search';dockCurrent('search');
 delete dialogue.completion;lastAudioTicket=null;
 if(!shouldMatch){
  saveDialogue();syncDialogueFilters();paintDialogue();get('voice').disabled=false;return;
 }
 const version=turnVersion;turnController=new AbortController();dialogue.ready=true;dialogue.finalQuestion=null;
 saveDialogue();get('voice').disabled=true;get('feedback').textContent='Clara reprend votre recherche…';
 try{
  if(!(await finishRenoMatch(version)))return;
  saveDialogue();syncDialogueFilters();paintDialogue();get('feedback').textContent='';
  turnController=null;get('voice').disabled=false;await playReply(lastAudioTicket);
 }finally{if(version===turnVersion){turnController=null;get('voice').disabled=false;}}
};
async function runClaraTurn(message){
 if(turnController||!message?.trim())return;spoken=!window.claraVoicePaused;window.renoRecommendation=null;window.bubbleView='search';dockCurrent('search');stopVoiceCapture();const version=++turnVersion;turnController=new AbortController();
 get('transcript').hidden=message==='Je consulte cette fiche. Guidez-moi pour la suite.';get('transcript').textContent=get('transcript').hidden?'':'Vous · '+message;get('feedback').textContent='Clara réfléchit…';get('voice').disabled=true;
 get('answers').querySelectorAll('button').forEach(b=>b.disabled=true);
 const transitionDone=new Promise(resolve=>setTimeout(resolve,reduced.matches?0:560));
 try{
 const financeText=normalize(message).replace(/[.!?]+$/,'').trim();
 const finance=dialogue.finalQuestion==='financing'?({'oui':'yes','pas necessaire':'not_needed','non':'not_needed','peu importe':'indifferent'}[financeText]||null):null;
 let data;
 if(finance){data={reply:dialogue.reply,choices:[],facts:{...dialogue.facts,financingPreference:finance},ready:true,audioTicket:null};}
 else{
 const r=await fetch('/api/reno-bulles/clara-turn',{method:'POST',headers:{'Content-Type':'application/json'},signal:turnController.signal,body:JSON.stringify({message,history:dialogue.history.slice(-20),state:{facts:dialogue.facts,knownHome:home?{city:home.city,propertyId:home.propertyId||null,confirmedLocation:home.confirmedLocation===true}:null,currentQuestion:dialogue.reply,selectedProfile:selectedProfileContext(),availableProfiles:[]}})});
 if(!r.ok)throw Error(r.status===429?'rate':'service');data=await r.json();if(version!==turnVersion)return;
 }
 // Guard older server revisions too: visit slots never block qualification.
 if(get('publicProfile').hidden&&/matin|après.midi|moment.*(?:inspection|visite|rendez.vous)|disponibilit|horaire|le soir|fin de semaine/i.test(data.reply+' '+data.choices.map(c=>c.label).join(' '))){
  const f=data.facts;
  if(f.service&&f.city&&(f.problem||f.surface||f.area||f.material)){
   data.ready=!!f.timing;data.reply=data.ready?'Je cherche l’entrepreneur le plus compatible avec votre projet.':'Quand souhaitez-vous réaliser les travaux?';
   data.choices=data.ready?[]:['Dès que possible','Dans les prochains mois','L’année prochaine','Peu importe'].map(label=>({label,value:label}));data.audioTicket=null;
  }
 }

 dialogueUndo.push(structuredClone(dialogue));if(dialogueUndo.length>20)dialogueUndo.shift();
 dialogue={history:[...dialogue.history,{role:'user',content:message},{role:'assistant',content:data.reply}].slice(-20),facts:data.facts,reply:data.reply,choices:data.choices,ready:data.ready===true};
 await transitionDone;if(version!==turnVersion)return;
 lastAudioTicket=data.audioTicket;
 if(dialogue.ready&&!(await finishRenoMatch(version)))return;
 saveDialogue();syncDialogueFilters();recordWork();paintDialogue();get('feedback').textContent='';get('answer').value='';
 turnController=null;get('voice').disabled=false;await playReply(lastAudioTicket);
 }catch(e){if(version!==turnVersion)return;paintDialogue();get('answer').value=message;get('writeAnswer').open=true;get('feedback').textContent=e.message==='rate'?'Clara a besoin d’un instant. Votre réponse est conservée.':'La conversation est momentanément indisponible. Votre réponse est conservée : réessayez.';}
 finally{if(version===turnVersion){turnController=null;get('voice').disabled=false;}}
}
function dispatchClaraAnswer(text){
 if(dialogue.completion==='saved-no-match'&&/^(oui|oui merci|nouvelle demande|nouvelle recherche|reinitialiser)[.! ]*$/i.test(normalize(text))){filters.reset();return;}
 const selected=dialogue.choices.find(c=>normalize(c.label).replace(/[.!?]/g,'')===normalize(text).replace(/[.!?]/g,''));
 const action=selected?.value;
 if(['bookPro','quotePro','callPro'].includes(action) && selectedProfileContext()?.availableActions.includes(action)){profileRequest(action);return;}
 if(action==='newRequest'){filters.reset();return;}
 if(action==='matchAddress'){window.openAddressGate();return;}
 if(action==='retryMatch'){window.resumeRenoSearch();return;}
 if(action==='back'){location.hash='bubbles';return;}
 if(action==='continueUNPRO'){location.assign(claraHandoffUrl());return;}
 if(!get('publicProfile').hidden && /^(appeler|prendre rendez.vous|demander une soumission)$/i.test(text)){guideFollowup(text);return;}
 runClaraTurn(text);
}
submitClaraAnswer=function(){const text=get('answer').value.trim();if(text)dispatchClaraAnswer(text);};
ask=function(){if(!get('publicProfile').hidden){showProfileGuide(false);return;}syncDialogueFilters();paintDialogue();};
claraHandoffUrl=function(){return 'https://unpro.ca/conversation';};
get('voice').onclick=()=>{window.setClaraVoicePaused?.(false);if(currentRecognition){currentRecognition.stop();return;}if(recording){recording.stop();return;}if(turnController||transcribing||openingMicrophone)return;if(currentLine){stopClaraSpeech();introduced=true;listen();return;}setBubbleView('search');spoken=true;if(!introduced){introduce(true);return;}listen();};
get('voiceLabel').textContent='Parler à Clara';
filters.addEventListener('reset',()=>{window.setClaraVoicePaused?.(false);window.cancelClaraIntro?.();window.renoRecommendation=null;lastAudioTicket=null;recentWorkVersion++;dialogueUndo=[];window.bubbleView='search';dockCurrent('search');turnVersion++;turnController?.abort();turnController=null;stopVoiceCapture();dialogue={history:[],facts:{},reply:'Quels travaux avez-vous en tête?',choices:[{label:'Isoler',value:'Isoler'},{label:'Inspection de toiture',value:'Inspection de toiture'},{label:'Faire peindre',value:'Faire peindre'}],ready:false};saveDialogue();requestAnimationFrame(()=>{syncDialogueFilters();paintDialogue();loadRecentWork();get('voice').disabled=false;dialogue.reply=MAUDE_LINES.intro;saveDialogue();paintDialogue();introduce(true);});});
syncDialogueFilters();if(city.value==='' && home?.city)city.value=String(cities.indexOf(home.city));window.bubbleView='home';syncDialogueFilters();paintDialogue();map.before(get('mapOptions'));

markFeatured();
restoreShare();
showPage();
ask();
syncMotion();
// Speech begins only after an explicit user interaction (mobile autoplay and cost control).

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
 dialogue=dialogueUndo.pop();lastAudioTicket=null;saveDialogue();syncDialogueFilters();paintDialogue();get('transcript').hidden=true;get('feedback').textContent='';
};
