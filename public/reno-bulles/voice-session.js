// One foreground voice session. Never re-open a paused or hidden microphone.
(() => {
 let retryTimer;
 window.claraVoicePaused=false;window.claraVoiceEpoch=0;
 const pause=document.createElement('button');
 pause.type='button';pause.id='claraVoicePause';pause.className='voice-session-control';
 get('writeAnswer').before(pause);
 function paint(){pause.textContent=window.claraVoicePaused?'Reprendre la conversation':'Mettre en pause';pause.setAttribute('aria-pressed',String(window.claraVoicePaused));}
 window.setClaraVoicePaused=value=>{
  window.claraVoicePaused=value;clearTimeout(retryTimer);paint();
  if(value){window.claraVoiceEpoch++;spoken=false;stopVoiceCapture();crystalState('idle');get('voiceLabel').textContent='Conversation en pause';}
 };
 window.resumeClaraListening=()=>{
  if(window.claraVoicePaused||document.hidden||!spoken)return false;
  clearTimeout(retryTimer);
  const version=turnVersion;
  retryTimer=setTimeout(()=>{
   if(window.claraVoicePaused||document.hidden||version!==turnVersion||turnController||currentLine||currentRecognition||recording||transcribing||openingMicrophone)return;
   listen();
  },700);
  return true;
 };
 pause.onclick=()=>{
  const resume=window.claraVoicePaused;window.setClaraVoicePaused(!resume);
  if(resume){spoken=true;if(!introduced)introduce(true);else listen();}
 };
 get('useTextInstead').addEventListener('click',()=>window.setClaraVoicePaused(true));
 get('writeAnswer').querySelector('summary').addEventListener('click',()=>{if(!get('writeAnswer').open)window.setClaraVoicePaused(true);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)window.setClaraVoicePaused(true);});
 addEventListener('pagehide',()=>window.setClaraVoicePaused(true));
 paint();
})();
