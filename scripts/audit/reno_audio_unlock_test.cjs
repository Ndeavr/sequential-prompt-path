const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('public/reno-bulles/address-gate.js','utf8');
const code=source.slice(source.indexOf('const NativeAudio='),source.indexOf('// Intro:'));
(async()=>{
 const events={};let primes=0,spoken=0;
 class Audio{
  constructor(src){this.src=src||'';this.paused=true;this.primed=false;}
  pause(){this.paused=true;}
  play(){
   if(this.src.startsWith('data:')){this.primed=true;primes++;return Promise.resolve();}
   if(!this.primed)return Promise.reject(new DOMException('Blocked','NotAllowedError'));
   this.paused=false;spoken++;return Promise.resolve();
  }
 }
 const c=vm.createContext({window:{Audio},addEventListener:(key,fn)=>events[key]=fn});
 vm.runInContext(code,c);
 const first=new c.window.Audio('blob:intro');
 await assert.rejects(first.play(),{name:'NotAllowedError'});
 events.pointerdown();await Promise.resolve();await Promise.resolve();
 assert.equal(primes,1,'First gesture must unlock after rejected autoplay');
 const retry=new c.window.Audio('blob:intro-retry');assert.equal(retry,first);
 await retry.play();assert.equal(spoken,1);
 // Gestures cannot prime/pause over an already owned reply.
 events.pointerdown();assert.equal(primes,1);assert.equal(retry.paused,false);
 for(const id of ['question-1','question-2']){const reply=new c.window.Audio('blob:'+id);assert.equal(reply,first);await reply.play();}
 assert.equal(spoken,3);
 console.log('PASS: rejected autoplay releases lock; first gesture unlocks; introduction and first two replies reuse unlocked audio; gestures preserve active speech.');
})().catch(e=>{console.error(e);process.exit(1);});
