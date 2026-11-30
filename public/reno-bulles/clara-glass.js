// Clara · verre vivant: canvas ribbons behind the existing text; amplitude only from real audio.
(()=>{
const stage=document.querySelector('#claraUniverse .crystal-stage')||document.querySelector('#claraPanel .crystal-stage');if(!stage)return;
const canvas=document.createElement('canvas');canvas.className='glass-ribbons';canvas.setAttribute('aria-hidden','true');
const shine=document.createElement('span');shine.className='glass-shine';shine.setAttribute('aria-hidden','true');stage.prepend(shine);stage.prepend(canvas);
const g=canvas.getContext('2d');const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const lowCpu=(navigator.hardwareConcurrency||4)<=4;const DPR=Math.min(devicePixelRatio||1,lowCpu?1.5:2);const FRAME=lowCpu?1000/30:1000/60;
const PAL={idle:['#F5F8FF','#c9b6ff'],listening:['#5ff3ff','#2fd6c0'],thinking:['#8b5cff','#c084fc'],speaking:['#A9BCDF','#f78fb3']};
// ---- audio measurement (shared context, no new getUserMedia, one MediaElementSource per element)
let ctx=null,micStream=null,micSrc=null,micAn=null,outAn=null;const outSources=new WeakMap();
const AC=window.AudioContext||window.webkitAudioContext;
function context(){if(!AC)return null;if(!ctx){try{ctx=new AC();}catch{return null;}}return ctx;}
addEventListener('pointerdown',()=>{const c=context();c&&c.state==='suspended'&&c.resume().catch(()=>{});},{capture:true});
if(navigator.mediaDevices?.getUserMedia){const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 navigator.mediaDevices.getUserMedia=async c=>{const s=await gum(c);if(c&&c.audio)micStream=s;return s;};}
function micAnalyser(){
 if(!micStream||!micStream.getAudioTracks().some(t=>t.readyState==='live')){releaseMic();return null;}
 const c=context();if(!c||c.state!=='running')return null;
 if(!micAn){try{micSrc=c.createMediaStreamSource(micStream);micAn=c.createAnalyser();micAn.fftSize=512;micSrc.connect(micAn);}catch{releaseMic();return null;}}
 return micAn;
}
function releaseMic(){try{micSrc?.disconnect();}catch{}micSrc=null;micAn=null;if(micStream&&!micStream.getAudioTracks().some(t=>t.readyState==='live'))micStream=null;}
function outAnalyser(){
 const el=typeof maudeAudio!=='undefined'?maudeAudio:null;if(!el||el.paused)return null;
 const c=context();if(!c||c.state!=='running')return null; // never route audio through a suspended context
 if(!outSources.has(el)){try{const s=c.createMediaElementSource(el);if(!outAn){outAn=c.createAnalyser();outAn.fftSize=512;outAn.connect(c.destination);}s.connect(outAn);outSources.set(el,s);}catch{return null;}}
 return outAn;
}
const buf=new Float32Array(512);
function rms(an){if(!an)return null;an.getFloatTimeDomainData(buf);let s=0;for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];const r=Math.sqrt(s/buf.length);return r<.012?0:Math.min(1,(r-.012)*9);}
// ---- state from the existing app
function state(){
 const d=document.getElementById('crystal')?.dataset.state;
 if(d==='speaking')return 'speaking';if(d==='listening')return 'listening';
 const busy=(typeof turnController!=='undefined'&&turnController)||(typeof transcribing!=='undefined'&&transcribing)||(typeof currentLine!=='undefined'&&currentLine&&typeof maudeRequest!=='undefined'&&maudeRequest&&!maudeRequest.signal.aborted&&(!maudeAudio||maudeAudio.paused))||d==='starting';
 return busy?'thinking':'idle';
}
// ---- render
let w=0,h=0,raf=0,last=0,level=0,cur='idle',t0=performance.now();
function size(){const r=canvas.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);canvas.width=Math.round(w*DPR);canvas.height=Math.round(h*DPR);g.setTransform(DPR,0,0,DPR,0,0);}
function ribbon(t,i,amp,cols,rot){
 const base=h*(.74+i*.06),A=h*(.035+amp*.11)*(1-i*.18),k=(Math.PI*2)/w*(1.1+i*.35),ph=t*(.6+i*.25)+i*1.7;
 const grad=g.createLinearGradient(0,0,w,0);grad.addColorStop(0,'transparent');grad.addColorStop(.3,cols[i%2]);grad.addColorStop(.7,cols[(i+1)%2]);grad.addColorStop(1,'transparent');
 g.save();if(rot){g.translate(w/2,h/2);g.rotate(t*.35+i*2.1);g.translate(-w/2,-h/2);}
 g.beginPath();for(let x=0;x<=w;x+=4){const y=base+Math.sin(x*k+ph)*A+Math.sin(x*k*.5-ph*.7)*A*.5;x?g.lineTo(x,y):g.moveTo(x,y);}
 g.strokeStyle=grad;g.globalAlpha=.34-i*.08;g.lineWidth=(10-i*2.5)*(1+amp*.6);g.lineCap='round';g.stroke();g.globalAlpha*=.35;g.lineWidth*=2.4;g.stroke();g.restore();
}
function draw(now){
 const s=state();if(s!==cur){cur=s;stage.dataset.glass=s;}
 let target=0;
 if(s==='listening'){const v=rms(micAnalyser());target=v==null?0:v;} else releaseMic();
 if(s==='speaking'){const v=rms(outAnalyser());target=v==null?0:v;}
 level+=(target-level)*.25;
 const t=(now-t0)/1000*(s==='idle'?.35:s==='thinking'?.9:.7),breathe=s==='idle'?.08+.06*Math.sin(now/1600):0;
 g.clearRect(0,0,w,h);g.save();g.beginPath();g.arc(w/2,h/2,Math.min(w,h)/2-1,0,Math.PI*2);g.clip();g.globalCompositeOperation='lighter';
 const cols=PAL[s];for(let i=0;i<3;i++)ribbon(t,i,Math.max(breathe,level),cols,s==='thinking');
 g.restore();
}
function visible(){return !document.hidden&&!document.getElementById('bubblePage')?.hidden;}
function loop(now){raf=0;if(!visible()){releaseMic();return;}if(now-last>=FRAME){last=now;draw(now);}if(!reduced.matches)raf=requestAnimationFrame(loop);}
function start(){if(!raf&&visible()){size();raf=requestAnimationFrame(loop);}}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;releaseMic();}
// Reduced motion: one static frame per state change, no continuous animation.
const mo=new MutationObserver(()=>{if(reduced.matches){draw(performance.now());}});mo.observe(document.getElementById('claraPanel')||stage,{attributes:true,childList:true,characterData:true,subtree:true,attributeFilter:['data-state','disabled']});
const page=document.getElementById('bubblePage');if(page)new MutationObserver(()=>visible()?start():stop()).observe(page,{attributes:true,attributeFilter:['hidden']});
addEventListener('visibilitychange',()=>document.hidden?stop():start());addEventListener('pagehide',stop);
addEventListener('resize',()=>{size();if(reduced.matches)draw(performance.now());});
reduced.addEventListener?.('change',()=>{stop();start();});
window.claraGlass={state:()=>cur,level:()=>level,stop,start};
size();reduced.matches?draw(performance.now()):start();
})();
