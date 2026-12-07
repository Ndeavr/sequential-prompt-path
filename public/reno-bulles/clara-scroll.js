(() => {
 const box=document.querySelector('.crystal-transcript');
 if(!box)return;
 let frame=0,start=0,pausedUntil=0,lastText='';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function stop(){cancelAnimationFrame(frame);frame=0;}
 function tick(now){
  if(document.hidden){frame=requestAnimationFrame(tick);return;}
  if(now<pausedUntil){start=now-box.scrollTop/0.022-1800;frame=requestAnimationFrame(tick);return;}
  const max=box.scrollHeight-box.clientHeight;
  if(max<=1){stop();return;}
  const position=Math.max(0,(now-start-1800)*0.022);
  box.scrollTop=Math.min(max,position);
  if(position<max)frame=requestAnimationFrame(tick);else stop();
 }
 function update(){
  const text=box.textContent;
  if(text===lastText)return;lastText=text;stop();box.scrollTop=0;
  requestAnimationFrame(()=>{if(!reduced.matches){start=performance.now();frame=requestAnimationFrame(tick);}});
 }
 new MutationObserver(update).observe(box,{childList:true,subtree:true,characterData:true});
 for(const event of ['pointerdown','touchstart','wheel','keydown'])box.addEventListener(event,()=>{pausedUntil=performance.now()+10000;},{passive:true});
 box.setAttribute('tabindex','0');box.setAttribute('aria-label','Conversation avec Clara. Faites défiler pour lire; touchez la bulle pour parler.');
 reduced.addEventListener('change',()=>{stop();lastText='';update();});
 update();
})();
