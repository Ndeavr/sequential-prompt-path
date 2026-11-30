const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');
const nodes=new Map();function element(){return {textContent:'',open:false,events:{},setAttribute(){},before(){},querySelector(){return get('summary');},addEventListener(k,fn){this.events[k]=fn;}};}function get(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);}
let queued,stops=0,listens=0;const events={};const document={hidden:false,createElement:element,addEventListener(k,fn){events[k]=fn;}};
const c={window:{},document,get,spoken:true,introduced:true,turnVersion:1,turnController:null,currentLine:null,currentRecognition:null,recording:null,transcribing:false,openingMicrophone:false,stopVoiceCapture(){stops++;},crystalState(){},listen(){listens++;},introduce(){},setTimeout(fn){queued=fn;return 1;},clearTimeout(){queued=null;},addEventListener(k,fn){events[k]=fn;}};
vm.runInNewContext(fs.readFileSync('public/reno-bulles/voice-session.js','utf8'),c);
assert.equal(c.window.resumeClaraListening(),true);queued();assert.equal(listens,1);
c.window.resumeClaraListening();c.window.setClaraVoicePaused(true);assert.equal(queued,null);assert.equal(c.window.resumeClaraListening(),false);assert.equal(stops,1);assert.equal(c.spoken,false);
c.window.setClaraVoicePaused(false);c.spoken=true;c.window.resumeClaraListening();c.turnVersion++;queued();assert.equal(listens,1);
c.window.resumeClaraListening();c.currentLine={};queued();assert.equal(listens,1);c.currentLine=null;
document.hidden=true;events.visibilitychange();assert.equal(c.window.claraVoicePaused,true);assert.equal(c.window.resumeClaraListening(),false);
console.log('PASS: silence retry, explicit pause, stale-turn cancellation, speech ownership, hidden-page shutdown.');
