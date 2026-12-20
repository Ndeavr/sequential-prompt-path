/* Real public profiles during qualification; only the server can recommend a match. */
(() => {
 const panel=get('claraPanel'),stage=panel.querySelector('.crystal-stage');
 document.body.classList.add('orbit-experience');
 const universe=document.createElement('div');universe.id='claraUniverse';stage.before(universe);universe.append(stage);
 const label=document.createElement('span');label.className='clara-name';label.textContent='Clara';stage.prepend(label);
 const skin=document.createElement('link');
 skin.rel='stylesheet';skin.href='/reno-bulles/reel.css';document.head.append(skin);
 label.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" class="rb-smile" viewBox="0 0 40 26" fill="white"><rect x="5" y="1" width="6" height="12" rx="3"/><rect x="29" y="1" width="6" height="12" rx="3"/><path d="M10 17Q20 29 30 17" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>');
 function burst(el){
  const {left,top,width,height}=el.getBoundingClientRect();
  if(!width||!height)return;
  const ring=document.createElement('span');
  Object.assign(ring.style,{position:'fixed',pointerEvents:'none',zIndex:'9999',left:left+'px',top:top+'px',width:width+'px',height:height+'px',border:'1px solid #a4eaff',borderRadius:'50%'});
  document.body.append(ring);
  for(let i=0;i<9;i++){
   const dot=document.createElement('i'),angle=i*2*Math.PI/9;
   Object.assign(dot.style,{position:'absolute',left:50+50*Math.cos(angle)+'%',top:50+50*Math.sin(angle)+'%',background:'#adceff',width:'5px',height:'5px',borderRadius:'50%'});
   ring.append(dot);
  }
  ring.animate([{transform:'scale(.78)',opacity:1},{transform:'scale(1.65)',opacity:0}],{duration:510,easing:'ease-out'}).finished.finally(()=>ring.remove());
 }
 // Keep secondary controls outside the main visual scene.
 const options=panel.querySelector('.clara-options');
 options.querySelector('summary').textContent='Options';get('writeAnswer').querySelector('summary').textContent='Écrire';
 const controls=panel.querySelector('.question-controls');controls.append(panel.querySelector('.reset-conversation'));
 options.append(get('answerTrail'),get('micCheck'));
 const closeHelp=document.createElement('button');closeHelp.type='button';closeHelp.className='close-microphone-help';closeHelp.textContent='Fermer';closeHelp.onclick=()=>{get('microphoneHelp').hidden=true;};get('microphoneHelp').prepend(closeHelp);
 const micIcon=document.createElement('span');micIcon.className='orbit-mic-icon';micIcon.setAttribute('aria-hidden','true');micIcon.innerHTML='<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>';get('voice').prepend(micIcon);
 get('voice').setAttribute('aria-label','Parler à Clara');
 // Whole orb starts the same microphone controller. Dragging the transcript remains scrolling.
 let pointerStart=null;
 stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','Clara. Touchez la bulle ou appuyez sur Entrée pour parler.');
 stage.style.cursor='pointer';
 stage.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY};});
 stage.addEventListener('click',e=>{
  if(e.target.closest('button,a,input,summary'))return;
  if(pointerStart&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>12){pointerStart=null;return;}
  pointerStart=null;if(window.getSelection()?.toString())return;
  window.cancelClaraIntro?.();get('voice').click();
 });
 stage.addEventListener('keydown',e=>{if(e.target!==stage||!['Enter',' '].includes(e.key))return;e.preventDefault();window.cancelClaraIntro?.();get('voice').click();});
 const sky=document.createElement('div');sky.id='orbitCandidates';universe.append(sky);
 const caption=document.createElement('p');caption.className='orbit-caption';caption.setAttribute('role','status');universe.after(caption);
 const intro=document.createElement('div');intro.className='orbit-heading';intro.innerHTML='<p>Votre projet prend forme.</p><a href="/entrepreneurs">Je suis entrepreneur</a>';options.prepend(intro);
 const actions=document.createElement('div');actions.className='orbit-actions';actions.innerHTML='<button type="button" id="tryOrbitDemo">Essayer le parcours démo</button><button type="button" id="reviewOrbit" hidden>Revoir les alternatives</button>';
 options.append(actions);caption.after(options);
 const result=document.createElement('section');result.id='orbitResult';result.hidden=true;universe.after(result);result.after(get('answers'));get('answers').after(get('writeAnswer'));get('writeAnswer').after(caption);caption.after(controls);controls.after(options);
 const dialog=document.createElement('dialog');dialog.id='demoBubbleDialog';dialog.innerHTML='<form method="dialog"><button class="close-demo" aria-label="Fermer">Fermer</button></form><p class="demo-tag">Entreprise fictive · Démo</p><h2></h2><p class="demo-description"></p><a href="https://unpro.ca/conversation">Chercher un professionnel réel avec Clara</a>';document.body.append(dialog);
 const palettes=['#72bdf3','#c59af4','#A9BCDF','#84cec4','#e0a1c9','#a6c68b'];
 const examples=[['Toiture Nord','Toiture'],['Couvreurs Atlas','Toiture'],['Toits Boréal','Toiture'],['Plomberie Nova','Plomberie'],['Peinture Alba','Peinture'],['Thermo Horizon','Thermopompe']];
 let demoStep=-1,selected=null,previousVisible=new Set(),showAll=false;
 const demoQuestions=['Quels travaux avez-vous en tête?','Dans quelle ville?','Quel type de toiture avez-vous?','Voici votre résultat de démonstration.'];
 const originalPaint=paintDialogue;
 let publicProfiles=[],profileState='idle',profileKey=null,profileController=null;
 let winnerLogoKey=null,winnerLogo=null,winnerLogoController=null;
 const placeName=value=>normalize(value||'').replace(/[^a-z0-9]+/g,' ').trim();
 // Descriptive discovery mirrors the declared region in match-lead/gates.ts.
 // The regression check compares this set with the canonical exported set;
 // final recommendation eligibility and scores still come only from the server.
 const RIVE_SUD_CITIES=new Set([
  "rive-sud", "longueuil", "brossard", "saint-lambert", "boucherville", "saint-hubert",
  "greenfield-park", "le-vieux-longueuil", "vieux-longueuil", "saint-bruno-de-montarville",
  "saint-bruno", "la-prairie", "candiac", "delson", "sainte-catherine", "saint-constant",
  "chateauguay", "chambly", "carignan", "varennes", "sainte-julie", "saint-basile-le-grand",
  "mercier", "lery",
 ]);
 function refreshPublicProfiles(){
  const trade=service.value===''?'':trades[Number(service.value)]?.[0]||'';
  if(profileKey===trade)return;
  profileKey=trade;publicProfiles=[];profileState='loading';profileController?.abort();
  const controller=new AbortController();profileController=controller;
  const deadline=setTimeout(()=>{if(profileController!==controller)return;controller.abort();profileState='error';paintOrbit();},20000);
  Promise.resolve().then(()=>window.loadRenoPublicProfiles(trade,controller.signal)).then(profiles=>{
   if(profileController!==controller||controller.signal.aborted)return;
   publicProfiles=profiles;profileState='ready';paintOrbit();
  }).catch(()=>{if(profileController!==controller)return;profileState='error';paintOrbit();}).finally(()=>clearTimeout(deadline));
 }
 function currentCandidates(){
  if(demoStep>=0)return [
   {id:'nord',name:'Toiture Nord',trade:'Toiture',detail:'Laval · Toit plat',demo:true,eligible:demoStep<3||selected==='Toit plat'},
   {id:'atlas',name:'Couvreurs Atlas',trade:'Toiture',detail:'Laval · Toit en pente',demo:true,eligible:demoStep<3||selected==='Toit en pente'},
   {id:'boreal',name:'Toits Boréal',trade:'Toiture',detail:'Laval · Je ne sais pas',demo:true,eligible:demoStep<3||selected==='Je ne sais pas'},
   ...examples.slice(3).map(([name,trade],i)=>({id:'other'+i,name,trade,demo:true,eligible:demoStep===0}))
  ];
  if(dialogue.ready&&window.renoRecommendation?.status!=='address'){const m=window.renoRecommendation?.status==='matched'?window.renoRecommendation.match:null;return m?[{...m,logoUrl:publicProfiles.find(p=>p.id===m.id)?.logoUrl||null,demo:false,realMatch:true,eligible:true}]:[];}
  refreshPublicProfiles();
  const location=placeName(dialogue.facts.city||home?.city||'');
  const painting=normalize([dialogue.facts.paintingLocation,dialogue.facts.surface].filter(Boolean).join(' '));
  return publicProfiles.filter(profile=>{
   if(location&&!profile.areas.some(area=>placeName(area)===location||placeName(area)==='rive sud'&&RIVE_SUD_CITIES.has(location.replace(/\s+/g,'-'))))return false;
   const services=normalize([profile.trade,...profile.services].join(' '));
   if(/exterieur|exterior/.test(painting)&&/interieur|interior/.test(services)&&!/exterieur|exterior/.test(services))return false;
   return true;
  }).slice(0,service.value===''?6:3).map(profile=>({...profile,demo:false,publicProfile:true,eligible:true}));
 }
 function openCandidate(c){
  if(c.realMatch||c.publicProfile){if(c.slug)location.assign('/entrepreneur/'+encodeURIComponent(c.slug));return;}
  if(!c.demo){chooseBubble(0);return;}
  dialog.querySelector('h2').textContent=c.name;
  dialog.querySelector('.demo-description').textContent=(c.detail?c.detail+' — ':'')+'Exemple fictif pour découvrir le jumelage. Aucun rendez-vous ni contact n’est disponible pour cette entreprise.';
  dialog.showModal();
 }
 function addLogo(b,url){
  if(!url)return;
  const img=document.createElement('img');img.className='satellite-logo';img.alt='';img.src=url;img.referrerPolicy='no-referrer';
  img.onerror=()=>img.remove();b.prepend(img);
 }
 function refreshWinnerLogo(winner){
  const key=winner.id+'|'+winner.slug;
  if(winnerLogoKey===key)return;
  winnerLogoController?.abort();winnerLogoKey=key;winnerLogo=winner.logoUrl;
  if(winnerLogo||typeof window.loadRenoMatchLogo!=='function')return;
  const controller=new AbortController();winnerLogoController=controller;
  const timer=setTimeout(()=>controller.abort(),6000);
  window.loadRenoMatchLogo(winner,controller.signal).then(url=>{
   if(controller.signal.aborted||winnerLogoKey!==key||window.renoRecommendation?.match?.id!==winner.id)return;
   if(url){winnerLogo=url;paintOrbit();}
  }).catch(()=>{}).finally(()=>clearTimeout(timer));
 }
 function continueToBooking(winner){
  if(window.renoRecommendation?.status!=='matched'||window.renoRecommendation.match?.id!==winner.id||!dialogue.ready)return;
  if(!winner.slug||!home?.propertyId||home.confirmedLocation!==true){get('feedback').textContent='Votre propriété doit être confirmée pour poursuivre.';window.openAddressGate?.();return;}
  stopVoiceCapture();window.beginRenoBooking?.(winner.slug);
 }
 function paintOrbit(){
  if(!get('publicProfile').hidden)return;
  const candidates=currentCandidates(),matched=demoStep<0&&dialogue.ready&&window.renoRecommendation?.status==='matched'&&!!window.renoRecommendation.match;
  const isFinal=demoStep<0?matched:demoStep===3&&!showAll;
  universe.dataset.matched=String(matched);
  universe.dataset.candidateCount=String(candidates.length);
  // Keep a completed recommendation stable, and cancel stale logo lookups on restart.
  if(!matched){winnerLogoController?.abort();winnerLogoKey=null;winnerLogo=null;}
  else refreshWinnerLogo(candidates[0]);
  const active=candidates.filter(c=>c.eligible||showAll),n=active.length;
  const visible=new Set(active.map(c=>c.id));
  universe.dataset.final=String(isFinal);
  let popped=false;
  for(const el of [...sky.children]){
   if(previousVisible.has(el.dataset.id)&&!visible.has(el.dataset.id)){
    if(!reduced.matches)burst(el);
    popped=true;
   }
   if((isFinal&&!visible.has(el.dataset.id))||!candidates.some(c=>c.id===el.dataset.id))el.remove();
  }
  if(popped && typeof selectionTone==='function')selectionTone(true);
  candidates.forEach((c,i)=>{
   if(isFinal&&!c.eligible)return;
   const b=[...sky.children].find(el=>el.dataset.id===c.id)||document.createElement('button');
   const owner=b===document.activeElement;b.replaceChildren();b.type='button';b.className='satellite'+(c.realMatch?' recommended-pro':'');b.disabled=false;b.dataset.id=c.id;
   b.style.setProperty('--bubble-color',palettes[i%palettes.length]);
   const idx=active.findIndex(x=>x.id===c.id);
   let x,y;
   // Separate top/bottom arcs leave a clear central reading and touch zone.
   if(idx>=0){const slots=n===1?[[50,13]]:n<=3?[[17,26],[50,12],[83,26]]:n===7?[[22,15],[76,15],[12,44],[88,44],[15,76],[50,87],[85,76]]:[[22,15],[76,15],[12,47],[88,47],[22,81],[78,81]];[x,y]=slots[idx]||slots[0];}
   else{const j=candidates.filter(a=>!a.eligible).indexOf(c);x=17+j*33;y=87;b.classList.add('distant');}
   if(c.realMatch){x=50;y=36;}b.style.left=x+'%';b.style.top=y+'%';
   const name=document.createElement('strong');name.textContent=c.name;
   b.append(name);
   if(c.realMatch){
    addLogo(b,winnerLogo||c.logoUrl);
    const label=document.createElement('span');label.className='recommendation-label';label.textContent='Recommandé par Clara';b.prepend(label);
    const next=document.createElement('span');next.className='recommendation-next';next.textContent='→';next.setAttribute('aria-hidden','true');b.append(next);
    b.setAttribute('aria-label',(window.claraCampaignEnglish?'Book an appointment with ':'Prendre rendez-vous avec ')+c.name);
    b.onclick=()=>continueToBooking(c);
   }else{
    addLogo(b,c.logoUrl);
    const status=c.demo?'Démo':c.publicStatus==='verified_active'?'':'Vérification en cours';
    if(status){const badge=document.createElement('span');badge.textContent=status;badge.className='satellite-badge';b.append(badge);}
    b.setAttribute('aria-label',c.name+' — '+(c.demo?'entreprise fictive':status||'profil à évaluer')+(c.eligible?'':' — autre service'));
    b.onclick=()=>openCandidate(c);
   }
   if(!b.isConnected){
    sky.append(b);
    if(!reduced.matches&&!previousVisible.size)b.animate([{opacity:0,scale:.45},{opacity:1,scale:1}],{delay:i*75,duration:440,fill:'backwards'});
   }if(owner)b.focus({preventScroll:true});
   if(!reduced.matches&&previousVisible.size&&!previousVisible.has(c.id)&&c.eligible)b.animate([{opacity:.3,scale:.7},{opacity:1,scale:1}],{duration:650});
  });
  previousVisible=visible;
  get('reviewOrbit').hidden=demoStep<2;
  get('reviewOrbit').textContent=showAll?'Revenir à la sélection':'Revoir les alternatives';
  result.replaceChildren();result.hidden=!isFinal;
  if(isFinal&&demoStep>=0){const winner=active[0];if(winner){const h=document.createElement('h3');h.textContent=winner.name+' · Démo';const p=document.createElement('p');p.textContent=winner.detail+' · Jumelage simulé.';const b=document.createElement('button');b.textContent='Voir la fiche';b.onclick=()=>openCandidate(winner);const alternatives=document.createElement('button');alternatives.className='result-alternatives';alternatives.textContent='Revoir les alternatives';alternatives.onclick=()=>{showAll=true;paintOrbit();};result.append(h,p,b,alternatives);}}
  if(matched){
   const winner=active[0];result.hidden=!winner;
   if(winner){const p=document.createElement('p');p.className='recommendation-copy';p.setAttribute('role','status');p.textContent=dialogue.reply;result.append(p);
    if(Number.isFinite(winner.score)){const score=document.createElement('p');score.className='recommendation-score';score.textContent=(window.claraCampaignEnglish?'Match · ':'Compatibilité · ')+winner.score+' / 100';result.append(score);}
    if(winner.slug){const profile=document.createElement('button');profile.type='button';profile.className='result-profile';profile.textContent='Consulter la fiche';profile.onclick=()=>openCandidate(winner);result.append(profile);}
   }
  }
  caption.hidden=demoStep<0&&(isFinal||['empty','error','address'].includes(window.renoRecommendation?.status));
  caption.replaceChildren();
  if(demoStep>=0)caption.textContent='Simulation · Entreprises fictives.';
  else if(window.renoRecommendation?.status==='loading')caption.textContent='Clara recherche un entrepreneur compatible…';
  else if(profileState==='loading')caption.textContent='Chargement des entrepreneurs…';
  else if(profileState==='error'){
   caption.append(document.createTextNode('Les fiches sont momentanément indisponibles. '));
   const retry=document.createElement('button');retry.type='button';retry.textContent='Réessayer';retry.onclick=()=>{profileKey=null;paintOrbit();};caption.append(retry);
  }else caption.textContent=candidates.length?'Clara précise votre projet pour trouver le bon pro.':'La recherche se précise avec vos réponses.';
 }
 function paintDemo(){
  get('bubblePage').classList.remove('is-home');
  get('question').textContent=demoQuestions[demoStep];get('answers').replaceChildren();
  get('transcript').hidden=demoStep===0;get('transcript').textContent=demoStep===1?'Vous · Inspection de toiture':demoStep===2?'Vous · Laval':'Vous · '+selected;
  get('answerTrail').replaceChildren();get('feedback').textContent='';
  const choices=demoStep===0?['Inspection de toiture']:demoStep===1?['Laval']:demoStep===2?['Toit plat','Toit en pente','Je ne sais pas']:[];
  choices.forEach(text=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>advanceDemo(text);get('answers').append(b);});
  get('previousQuestion').disabled=demoStep===0;
  paintOrbit();
 }
 function advanceDemo(text){
  const v=normalize(text);let answer=demoStep===0&&/toit|inspection/.test(v)?'Inspection de toiture':demoStep===1&&/laval/.test(v)?'Laval':demoStep===2?/plat/.test(v)?'Toit plat':/sais pas/.test(v)?'Je ne sais pas':/pente/.test(v)?'Toit en pente':null:null;
  if(!answer){get('feedback').textContent='Choisissez une réponse proposée pour poursuivre la démo.';return;}
  stopVoiceCapture();selected=answer;demoStep=Math.min(3,demoStep+1);showAll=false;paintDemo();
 }
 paintDialogue=function(){originalPaint();if(demoStep>=0)paintDemo();else paintOrbit();};
 const dispatch=dispatchClaraAnswer;dispatchClaraAnswer=function(text){if(demoStep>=0)advanceDemo(text);else dispatch(text);};
 get('tryOrbitDemo').onclick=()=>{
  options.open=false;universe.scrollIntoView({block:'start',behavior:'smooth'});
  stopVoiceCapture();turnVersion++;turnController?.abort();turnController=null;get('voice').disabled=false;
  if(demoStep>=0){demoStep=-1;get('tryOrbitDemo').textContent='Essayer le parcours démo';paintDialogue();return;}
  if(!get('publicProfile').hidden)location.hash='bubbles';
  window.bubbleView='search';dockCurrent('search');demoStep=0;selected=null;showAll=false;
  get('tryOrbitDemo').textContent='Quitter la démo';paintDemo();
 };
 get('reviewOrbit').onclick=()=>{showAll=!showAll;paintOrbit();};
 const back=get('previousQuestion').onclick;get('previousQuestion').onclick=()=>{if(demoStep>=0){demoStep=Math.max(0,demoStep-1);showAll=false;paintDemo();}else back();};
 filters.addEventListener('reset',()=>{demoStep=-1;showAll=false;get('tryOrbitDemo').textContent='Essayer le parcours démo';});
 window.addEventListener('hashchange',()=>requestAnimationFrame(()=>{if(!get('bubblePage').hidden)paintDialogue();}));
 // One microphone entry point; its permission recovery remains in the existing controller.
 get('micCheck').hidden=true;
 get('voiceLabel').textContent='Parler à Clara';
 document.querySelectorAll('.forge-dock button').forEach(b=>{const text=document.createElement('span');text.className='orbit-nav-label';text.textContent=({home:'Explorer',search:'Recherche',appointments:'RDV',calendar:'RDV',favorites:'Favoris',profile:'Compte',account:'Compte'})[b.dataset.dock]||(/rendez/i.test(b.getAttribute('aria-label'))?'RDV':/profil/i.test(b.getAttribute('aria-label'))?'Compte':b.getAttribute('aria-label'));b.append(text);});
 paintOrbit();
 document.body.classList.remove('orbit-boot');
})();
