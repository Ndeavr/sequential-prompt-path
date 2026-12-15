/** Actual static voice functions, synthetic audio/recognition events, no network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync('public/reno-bulles/reno-app.js','utf8');
const engine=fs.readFileSync('public/reno-bulles/clara-engine.js','utf8');
const playback=app.slice(app.indexOf('let maudeRequest ='),app.indexOf('function introduce('));
const reply=engine.slice(engine.indexOf('async function playReply('),engine.indexOf('async function runClaraTurn('));
const mic=engine.slice(engine.indexOf("get('voice').onclick="),engine.indexOf("get('voiceLabel').textContent='Parler"));
const capture=app.slice(app.indexOf('function browserListen('),app.indexOf("get('voice').onclick ="));
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function harness({voice=null,blocked=false}={}){
 const nodes=new Map(),audio=[],requests=[],revoked=[],recognitions=[],timers=new Map();
 let state='idle',listens=0,submitted=0,views=0,nextTimer=0;
 const element=()=>({textContent:'',hidden:false,value:'',disabled:false,style:{setProperty(){}},remove(){nodes.delete(this.id);},before(node){nodes.set(node.id,node);}});
 for(const id of ['voice','voiceLabel','feedback','question','answer','transcript','micCheck','micStatus','crystal'])nodes.set(id,{...element(),id});
 const get=id=>nodes.get(id)||null;
 const c=vm.createContext({
  window:{claraVoicePaused:false,claraVoiceEpoch:0,setClaraVoicePaused(value){c.window.claraVoicePaused=value;},resumeClaraListening(){listens++;}},
  document:{hidden:false,createElement:element},get,spoken:true,currentLine:null,currentRecognition:null,recording:null,turnController:null,turnVersion:1,transcribing:false,openingMicrophone:false,introduced:false,
  AbortController,DOMException,Promise,MAUDE_LINES:{intro:'Bonjour, moi c’est Clara.',0:'Quelle pièce voulez-vous peindre?'},
  dialogue:{reply:'Quelle pièce voulez-vous peindre?',choices:[{label:'Salon'}]},
  URL:{createObjectURL:()=>`blob:synthetic-${audio.length}`,revokeObjectURL:url=>revoked.push(url)},
  crystalState(value){state=value;},
  fetch:async(url,options)=>{requests.push({url,body:JSON.parse(options.body)});return {ok:true,headers:{get:name=>name==='Content-Type'?'audio/mpeg':voice},blob:async()=>({size:32})};},
  Audio:class{
   constructor(src){this.src=src;this.plays=0;this.pauses=0;this.paused=true;audio.push(this);}
   play(){this.plays++;if(blocked&&this.plays===1)return Promise.reject(new DOMException('User gesture required','NotAllowedError'));this.paused=false;this.onplaying?.();return Promise.resolve();}
   pause(){this.pauses++;this.paused=true;}
  },
  listen(){listens++;},introduce(){throw Error('A blocked response must not restart the intro');},setBubbleView(){views++;},
  submitClaraAnswer(){submitted++;},voiceFallback(message){get('feedback').textContent=message;},
  setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},
 });
 c.window.SpeechRecognition=class{
  constructor(){recognitions.push(this);}
  start(){this.onaudiostart?.();}
  stop(){this.onend?.();}
  abort(){}
 };
 vm.runInContext(playback+reply+capture+mic,c);
 return {c,get,audio,requests,revoked,recognitions,eval:code=>vm.runInContext(code,c),state:()=>state,listens:()=>listens,submitted:()=>submitted,views:()=>views};
}

// A successful cross-origin Maude response can have an unexposed voice header.
{
 const h=harness();let completed=0;h.c.done=()=>completed++;
 const pending=h.eval('speakClara(MAUDE_LINES.intro,done,true)');await tick();
 assert.equal(h.requests[0].body.key,'intro');assert.equal(h.audio.length,1);assert.equal(h.state(),'speaking');assert.equal(completed,0);
 h.get('voice').onclick();assert.equal(h.listens(),0);assert.equal(h.audio[0].pauses,0,'Mic tap must not cut Clara off');
 h.audio[0].onended();await pending;
 assert.equal(completed,1);assert.equal(h.c.introduced,true);assert.equal(h.eval('maudeRequest'),null);assert.equal(h.state(),'idle');assert.equal(h.revoked.length,1);
}
{
 const h=harness({voice:'different-voice'});await h.eval('speakClara(MAUDE_LINES.intro,()=>{},true)');
 assert.equal(h.audio.length,0);assert.equal(h.listens(),0);assert.match(h.get('feedback').textContent,/indisponible/);
}
// Retry the downloaded current reply within a gesture, once, without paying for TTS twice.
{
 const h=harness({blocked:true});h.get('question').textContent=h.c.dialogue.reply;
 const pending=h.eval('playReply({payload:"synthetic",signature:"synthetic"})');await tick();
 assert.equal(h.requests.length,1);assert.ok(h.get('claraAutoplay'));assert.equal(h.listens(),0);assert.equal(h.state(),'idle');
 h.get('voice').onclick();await tick();
 assert.equal(h.audio.length,1);assert.equal(h.audio[0].plays,2);assert.equal(h.requests.length,1);assert.equal(h.views(),0);assert.equal(h.get('question').textContent,h.c.dialogue.reply);
 h.audio[0].onended();await pending;assert.equal(h.listens(),1);assert.equal(h.get('claraAutoplay'),null);assert.equal(h.revoked.length,1);
}
// Pausing or changing a turn cancels pending autoplay and discards stale retry closures.
{
 const h=harness({blocked:true});const pending=h.eval('playReply({payload:"synthetic",signature:"synthetic"})');await tick();
 const staleRetry=h.get('claraAutoplay').onclick;
 h.eval('stopClaraSpeech()');await pending;staleRetry();await tick();
 assert.equal(h.audio[0].plays,1);assert.equal(h.listens(),0);assert.equal(h.get('claraAutoplay'),null);assert.equal(h.revoked.length,1);
}
// Partial transcripts appear immediately; late browser events cannot overwrite a newer turn.
{
 const h=harness();h.eval('browserListen()');const rec=h.recognitions[0];
 rec.onresult({resultIndex:0,results:[Object.assign([{transcript:'Le salon'}],{isFinal:false})]});
 assert.equal(h.get('transcript').textContent,'Vous · Le salon');assert.equal(h.get('transcript').hidden,false);assert.equal(h.submitted(),0);
 rec.onend();assert.equal(h.get('answer').value,'Le salon');assert.equal(h.submitted(),1);rec.onend();assert.equal(h.submitted(),1);
 h.eval('browserListen()');const stale=h.recognitions[1];h.c.turnVersion++;h.c.currentRecognition=null;h.get('transcript').textContent='Vous · Nouvelle réponse';
 stale.onresult({resultIndex:0,results:[Object.assign([{transcript:'Ancienne réponse'}],{isFinal:true})]});stale.onerror({error:'network'});stale.onend();
 assert.equal(h.get('transcript').textContent,'Vous · Nouvelle réponse');assert.equal(h.submitted(),1);assert.equal(h.listens(),0);
}
console.log('PASS Maude CORS, explicit identity refusal, gesture-only cached playback recovery, speech ownership, cancellation and immediate/stale transcript handling.');
