// One foreground voice session. Never re-open a paused or hidden microphone.
(() => {
 let retryTimer=null;
 window.claraVoicePaused=false;try{window.claraVoicePaused=localStorage.getItem('reno-clara-muted')==='true';}catch{}window.claraVoiceEpoch=0;
 const pause=document.createElement('button');
 pause.type='button';pause.id='claraVoicePause';pause.className='voice-session-control';
 get('writeAnswer').before(pause);
 const mute=document.createElement('button');mute.type='button';mute.id='claraSound';mute.className='voice-session-control';get('fullscreenToggle').before(mute);
 const awaitingPlayback=()=>typeof pendingClaraPlayback!=='undefined'&&!!pendingClaraPlayback;
 const active=()=>!!(retryTimer||turnController||currentLine||currentRecognition||recording||transcribing||openingMicrophone);
 function paint(){
  const state=window.claraVoicePaused?'paused':awaitingPlayback()?'blocked':active()?'active':'idle';
  pause.textContent={paused:'Reprendre la conversation',blocked:'Écouter Clara',active:'Mettre en pause',idle:'Démarrer Clara'}[state];
  pause.setAttribute('aria-pressed',String(window.claraVoicePaused));pause.setAttribute('data-state',state);
  mute.textContent=window.claraVoicePaused?'Muet':'Son';mute.setAttribute('aria-pressed',String(!window.claraVoicePaused));mute.setAttribute('aria-label',window.claraVoicePaused?'Activer la voix de Clara':'Couper la voix de Clara');
 }
 function clearRetry(){clearTimeout(retryTimer);retryTimer=null;}
 window.refreshClaraVoiceControl=paint;
 window.setClaraVoicePaused=(value,persist=true)=>{
  window.claraVoicePaused=!!value;clearRetry();if(persist)try{localStorage.setItem('reno-clara-muted',String(!!value));}catch{}
  if(value){window.claraVoiceEpoch++;spoken=false;stopVoiceCapture();crystalState('idle');get('voiceLabel').textContent='Écrire à Clara';if(persist)get('writeAnswer').open=true;}
  paint();
 };
 window.resumeClaraListening=()=>{
  clearRetry();
  if(window.claraVoicePaused||document.hidden||!spoken||awaitingPlayback()){paint();return false;}
  const version=turnVersion,epoch=window.claraVoiceEpoch;
  const timer=setTimeout(()=>{
   if(retryTimer!==timer)return;
   retryTimer=null;
   if(window.claraVoicePaused||document.hidden||version!==turnVersion||epoch!==window.claraVoiceEpoch||awaitingPlayback()||turnController||currentLine||currentRecognition||recording||transcribing||openingMicrophone){paint();return;}
   listen();paint();
  },700);
  retryTimer=timer;
  paint();
  return true;
 };
 mute.onclick=()=>{if(window.claraVoicePaused){window.setClaraVoicePaused(false);spoken=true;get('voice').click();}else window.setClaraVoicePaused(true);};
 pause.onclick=()=>{
  if(!window.claraVoicePaused&&!awaitingPlayback()&&active()){window.setClaraVoicePaused(true);return;}
  window.setClaraVoicePaused(false);spoken=true;get('voice').click();paint();
 };
 get('useTextInstead').addEventListener('click',()=>window.setClaraVoicePaused(true));
 get('writeAnswer').querySelector('summary').addEventListener('click',()=>{if(!get('writeAnswer').open)window.setClaraVoicePaused(true);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)window.setClaraVoicePaused(true,false);});
 addEventListener('pagehide',()=>window.setClaraVoicePaused(true,false));
 // Reflect real capture/playback ownership, including permission and autoplay failures.
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(paint);
  observer.observe(get('crystal'),{attributes:true,attributeFilter:['data-state']});
  observer.observe(get('voice'),{attributes:true,attributeFilter:['disabled']});
  observer.observe(get('voiceLabel'),{childList:true,characterData:true,subtree:true});
 }
 if(window.claraVoicePaused)get('writeAnswer').open=true;
 paint();
})();

