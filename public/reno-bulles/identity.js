/* Visual-only layer. No conversation, authentication or matching state is changed. */
(()=>{
 const depth=document.createElement('div');depth.className='identity-depth';depth.setAttribute('aria-hidden','true');
 [[170,-12,18,5,.45,27],[125,83,34,7,.4,33],[70,8,60,4,.42,25],[140,82,85,9,.3,37],[95,45,-5,8,.3,31],[190,-6,92,10,.25,43]].forEach(([size,x,y,blur,opacity,duration])=>{const b=document.createElement('i');b.style.cssText=`--size:${size}px;--x:${x}%;--y:${y}%;--blur:${blur}px;--opacity:${opacity};--duration:${duration}s`;depth.append(b);});document.body.prepend(depth);
 const stage=document.querySelector('.crystal-stage'),crystal=document.getElementById('crystal');if(!stage||!crystal)return;
 // Reuse the existing voice button from the whole spherical hit area; dragging text still scrolls.
 let pointer=null;stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','Clara — touchez la bulle pour parler');
 stage.addEventListener('pointerdown',e=>{pointer={x:e.clientX,y:e.clientY};});
 stage.addEventListener('click',e=>{if(e.target.closest('button,a,input,summary'))return;if(pointer&&Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>12)return;if(window.getSelection()?.toString())return;document.getElementById('voice')?.click();});
 stage.addEventListener('keydown',e=>{if(e.target!==stage||!['Enter',' '].includes(e.key))return;e.preventDefault();document.getElementById('voice')?.click();});
 const motion=matchMedia('(prefers-reduced-motion: reduce)');let frame,last=0,observedAudio,ctx,analyser,source,stream,samples;
 function detach(){source?.disconnect();stream?.getTracks().forEach(t=>t.stop());source=stream=analyser=null;}
 function sample(t){if(document.hidden)return;frame=requestAnimationFrame(sample);if(t-last<65)return;last=t;
  let active;try{active=typeof maudeAudio!=='undefined'?maudeAudio:null;}catch{}
  if(active!==observedAudio){detach();observedAudio=active;try{if(active?.captureStream){ctx??=new (window.AudioContext||window.webkitAudioContext)();stream=active.captureStream();if(stream.getAudioTracks().length){source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=64;source.connect(analyser);samples=new Uint8Array(analyser.frequencyBinCount);}}}catch{detach();}}
  const state=crystal.dataset.state||'idle';stage.dataset.visualState=state;
  let level=Number(crystal.style.getPropertyValue('--level'))||0;
  if(state==='speaking'&&analyser){analyser.getByteFrequencyData(samples);level=samples.reduce((s,v)=>s+v,0)/samples.length/150;}
  if(!motion.matches){stage.style.setProperty('--voice-energy',Math.min(1,level));if(state==='speaking'||state==='listening')stage.style.filter=`brightness(${1+Math.min(1,level)*.18})`;else stage.style.removeProperty('filter');}
 }
 function resume(){cancelAnimationFrame(frame);document.documentElement.toggleAttribute('data-identity-paused',document.hidden);if(document.hidden){detach();ctx?.suspend();}else{ctx?.resume().catch(()=>{});frame=requestAnimationFrame(sample);}}
 document.addEventListener('visibilitychange',resume);addEventListener('pagehide',()=>{cancelAnimationFrame(frame);detach();ctx?.close();});resume();
})();
// The actual answer buttons become the choice bubbles; no duplicate handlers or parallel state.
(()=>{
 const answers=document.getElementById('answers'),universe=document.getElementById('claraUniverse'),profile=document.getElementById('publicProfile');if(!answers||!universe)return;
 function arrange(){
  const inProfile=!profile.hidden;const buttons=[...answers.children].filter(e=>e.tagName==='BUTTON');
  universe.classList.toggle('has-choice-bubbles',!inProfile&&buttons.length>0);
  if(inProfile){const stage=document.querySelector('.crystal-stage');if(stage&&answers.previousElementSibling!==stage)stage.after(answers);answers.classList.remove('choice-bubbles');return;}
  if(answers.parentElement!==universe)universe.append(answers);answers.classList.add('choice-bubbles');
  const n=buttons.length;answers.dataset.count=String(n);
  const places=n===1?[[50,82]]:n===2?[[23,17],[77,17]]:n===3?[[23,17],[77,17],[50,85]]:n===4?[[23,16],[77,16],[23,84],[77,84]]:[[50,10],[17,29],[83,29],[23,84],[77,84]];
  buttons.forEach((b,i)=>{const [x,y]=places[i]||[50,94];b.style.setProperty('--choice-x',x+'%');b.style.setProperty('--choice-y',y+'%');});
 }
 new MutationObserver(arrange).observe(answers,{childList:true});addEventListener('hashchange',()=>requestAnimationFrame(arrange));arrange();
})();
