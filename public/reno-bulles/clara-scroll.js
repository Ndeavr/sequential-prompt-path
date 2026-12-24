/* Keep the reading position independent of speech energy and interim transcription. */
(() => {
 const box=document.querySelector('.crystal-transcript'),question=document.getElementById('question');
 if(!box||!question)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,last=0,delayUntil=0,pausedUntil=0,lastQuestion='';
 function stop(){cancelAnimationFrame(frame);frame=0;last=0;}
 function tick(now){
  frame=0;
  if(document.hidden||reduced.matches)return;
  const elapsed=last?Math.min(now-last,50):0;last=now;
  const max=Math.max(0,box.scrollHeight-box.clientHeight);
  if(max<=1)return;
  if(now>=Math.max(delayUntil,pausedUntil))box.scrollTop=Math.min(max,box.scrollTop+elapsed*.018);
  if(box.scrollTop<max-1)frame=requestAnimationFrame(tick);
 }
 function resume(){if(!frame&&!reduced.matches&&!document.hidden){last=0;frame=requestAnimationFrame(tick);}}
 function update(){
  const text=question.textContent;
  if(text!==lastQuestion){lastQuestion=text;stop();box.scrollTop=0;delayUntil=performance.now()+3000;pausedUntil=0;}
  resume();
 }
 new MutationObserver(update).observe(question,{childList:true,subtree:true,characterData:true});
 new ResizeObserver(resume).observe(box);
 for(const event of ['pointerdown','touchstart','wheel','keydown'])box.addEventListener(event,()=>{pausedUntil=performance.now()+12000;resume();},{passive:true});
 document.addEventListener('visibilitychange',()=>{stop();if(!document.hidden)resume();});
 reduced.addEventListener('change',()=>{stop();resume();});
 box.tabIndex=0;box.setAttribute('aria-label','Réponse de Clara. Faites défiler pour lire; touchez pour suspendre le défilement automatique.');
 update();
})();
