// One foreground voice session. Never re-open a paused or hidden microphone.
(() => {
 let retryTimer=null;
 window.claraVoicePaused=false;window.claraVoiceEpoch=0;
 const pause=document.createElement('button');
 pause.type='button';pause.id='claraVoicePause';pause.className='voice-session-control';
 get('writeAnswer').before(pause);
 const awaitingPlayback=()=>typeof pendingClaraPlayback!=='undefined'&&!!pendingClaraPlayback;
 const active=()=>!!(retryTimer||turnController||currentLine||currentRecognition||recording||transcribing||openingMicrophone);
 function paint(){
  const state=window.claraVoicePaused?'paused':awaitingPlayback()?'blocked':active()?'active':'idle';
  pause.textContent={paused:'Reprendre la conversation',blocked:'Écouter Clara',active:'Mettre en pause',idle:'Démarrer Clara'}[state];
  pause.setAttribute('aria-pressed',String(window.claraVoicePaused));pause.setAttribute('data-state',state);
 }
 function clearRetry(){clearTimeout(retryTimer);retryTimer=null;}
 window.refreshClaraVoiceControl=paint;
 window.setClaraVoicePaused=value=>{
  window.claraVoicePaused=!!value;clearRetry();
  if(value){window.claraVoiceEpoch++;spoken=false;stopVoiceCapture();crystalState('idle');get('voiceLabel').textContent='Conversation en pause';}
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
 pause.onclick=()=>{
  if(!window.claraVoicePaused&&!awaitingPlayback()&&active()){window.setClaraVoicePaused(true);return;}
  window.setClaraVoicePaused(false);spoken=true;get('voice').click();paint();
 };
 get('useTextInstead').addEventListener('click',()=>window.setClaraVoicePaused(true));
 get('writeAnswer').querySelector('summary').addEventListener('click',()=>{if(!get('writeAnswer').open)window.setClaraVoicePaused(true);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)window.setClaraVoicePaused(true);});
 addEventListener('pagehide',()=>window.setClaraVoicePaused(true));
 // Reflect real capture/playback ownership, including permission and autoplay failures.
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(paint);
  observer.observe(get('crystal'),{attributes:true,attributeFilter:['data-state']});
  observer.observe(get('voice'),{attributes:true,attributeFilter:['disabled']});
  observer.observe(get('voiceLabel'),{childList:true,characterData:true,subtree:true});
 }
 paint();
})();
