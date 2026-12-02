// Real mobile DOM, with deterministic audio/network mocks (no paid voice calls).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
 const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(() => {
  window.audioEvents=[];
  window.Audio=class {
   constructor(src){this.src=src||'';this.paused=true;this.primed=false;}
   pause(){this.paused=true;}
   play(){
    if(this.src.startsWith('data:')){this.primed=true;window.audioEvents.push('prime');return Promise.resolve();}
    if(!this.primed){window.audioEvents.push('blocked');return Promise.reject(new DOMException('Gesture required','NotAllowedError'));}
    this.paused=false;window.audioEvents.push('speech');
    setTimeout(()=>{this.onplaying?.();this.paused=true;this.onended?.();},30);return Promise.resolve();
   }
  };
 });
 let turns=0;
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='127.0.0.1')return route.continue();
  const action=u.searchParams.get('route');
  if(action==='clara-speech'||action==='clara-reply-audio')return route.fulfill({status:200,headers:{'Content-Type':'audio/mpeg','X-Clara-Voice':'2CjvGoUw3yLswYUbWLpH'},body:'mock-audio'});
  if(action==='clara-turn'){turns++;return route.fulfill({json:{reply:turns===1?'Quelle pièce voulez-vous peindre?':'Dans quelle ville?',choices:[{label:'Cuisine',value:'Cuisine'}],facts:{service:'peinture'},ready:false,audioTicket:{payload:'test',signature:'test'}}});}
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('http://127.0.0.1:8765/reno-bulles/');
 await page.waitForFunction(()=>window.audioEvents.includes('blocked'));
 // Do not let microphone fallback affect the audio ownership assertions.
 await page.evaluate(()=>{listen=()=>{};});
 await page.locator('#claraAutoplay').tap();
 await page.waitForFunction(()=>window.audioEvents.includes('speech'));
 assert.equal(turns,0,'Introduction plays on first retry, before any question is answered');
 await page.waitForFunction(()=>currentLine===null);
 await page.locator('#answers button').first().tap();
 await page.waitForFunction(()=>window.audioEvents.filter(e=>e==='speech').length===2);
 await page.waitForFunction(()=>currentLine===null);
 await page.locator('#answers button').first().tap();
 await page.waitForFunction(()=>window.audioEvents.filter(e=>e==='speech').length===3);
 assert.equal(turns,2);
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile DOM; blocked autoplay recovers on first touch; intro and first two replies speak; no page errors.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
