/** Mobile DOM smoke: local static runtime, all remote requests mocked, no external writes. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{try{const file=path.join(process.cwd(),'public',new URL(req.url,'http://local').pathname);const data=await readFile(file.endsWith('/')?file+'index.html':file);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')||file.endsWith('/')?'text/html':'application/octet-stream');res.end(data);}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{for(const width of [390,753]){
 const context=await browser.newContext({viewport:{width,height:900}});let mode='matched',inserts=0,legacy=false;const leads=new Set();
 await context.route('**/*',async route=>{const req=route.request(),url=new URL(req.url());if(url.origin===origin)return route.continue();
  const routeName=url.searchParams.get('route');
  if(routeName==='clara-turn')return route.fulfill({json:{reply:legacy?'Quel moment vous convient pour la visite d’inspection?':'Recherche…',choices:legacy?[{label:'Matinée',value:'Matinée'}]:[],ready:!legacy,facts:{service:'isolation',city:'Laval',surface:'Entretoit',timing:'Cet hiver',confirmedLocation:true}}});
  if(routeName==='clara-match'&&legacy)return route.fulfill({status:404,json:{}});
  if(url.pathname.endsWith('/match-lead'))return route.fulfill({json:{ok:true,matches:[{id:'low',score:60},{id:'best',score:92},{id:'middle',score:70}]}});
  if(url.pathname.endsWith('/contractors')){assert.equal(url.searchParams.get('id'),'eq.best');return route.fulfill({json:[{business_name:'Entreprise Test',slug:'entreprise-test'}]});}
  if(routeName==='clara-match')return mode==='error'?route.fulfill({status:502,json:{}}):route.fulfill({json:{match:mode==='empty'?null:{id:'synthetic-contractor',name:'Entreprise Test',score:92,slug:'entreprise-test'},reply:mode==='empty'?'Aucun entrepreneur admissible.':'Je vous recommande Entreprise Test.'}});
  if(url.pathname.endsWith('/properties'))return route.fulfill({json:[{id:'00000000-0000-4000-8000-000000000002',address:'123 Rue Exemple',city:'Laval'}]});
  if(url.pathname.endsWith('/leads')){if(req.method()==='POST'){const b=req.postDataJSON();inserts++;leads.add(b.id);return route.fulfill({json:[{id:b.id}]});}const id=(url.searchParams.get('id')||'').replace('eq.','');return route.fulfill({json:leads.has(id)?[{id}]:[]});}
  return route.fulfill({status:503,json:{}});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/reno-bulles/');await page.locator('#claraUniverse').waitFor();
 await page.evaluate(()=>{window.cancelClaraIntro();window.listenCalls=0;listen=()=>{window.listenCalls++;};});
 const orb=page.locator('.crystal-stage');await orb.click({position:{x:70,y:70}});assert.equal(await page.evaluate(()=>window.listenCalls),1);
 await page.locator('#voice').click();assert.equal(await page.evaluate(()=>window.listenCalls),2);
 await orb.focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>window.listenCalls),3);
 await page.evaluate(()=>{spoken=false;localStorage.setItem('sb-clmaqdnphbndvmmqvpff-auth-token',JSON.stringify({access_token:'synthetic',user:{id:'00000000-0000-4000-8000-000000000003'},expires_at:9999999999}));home={city:'Laval',propertyId:'00000000-0000-4000-8000-000000000002',confirmedLocation:true};});
 await page.evaluate(()=>runClaraTurn('Cet hiver'));assert.equal(await page.locator('#orbitCandidates .satellite').count(),1);assert.match(await page.locator('#orbitCandidates').innerText(),/92 \/ 100/);assert.equal(inserts,1);assert.equal(await page.getByRole('button',{name:'Prendre rendez-vous',exact:true}).count(),1);
 await page.evaluate(()=>runClaraTurn('Reprendre ma recherche'));assert.equal(inserts,1);
 mode='empty';await page.evaluate(()=>runClaraTurn('Reprendre ma recherche'));assert.equal(await page.locator('#orbitCandidates .satellite').count(),0);assert.match(await page.locator('#question').innerText(),/Aucun/);
 mode='error';await page.evaluate(()=>runClaraTurn('Reprendre ma recherche'));assert.equal(await page.locator('#orbitCandidates .satellite').count(),0);assert.equal(await page.getByRole('button',{name:'Réessayer la recherche',exact:true}).count(),1);assert.equal(inserts,1);
 legacy=true;mode='matched';await page.evaluate(()=>runClaraTurn('Reprendre ma recherche'));assert.equal(await page.locator('#orbitCandidates .satellite').count(),1);assert.match(await page.locator('#orbitCandidates').innerText(),/92 \/ 100/);assert.doesNotMatch(await page.locator('#question').innerText(),/matin|moment/i);assert.equal(inserts,1);
 await page.evaluate(()=>{home=null;});await page.evaluate(()=>runClaraTurn('Reprendre ma recherche'));assert.equal(await page.getByRole('button',{name:'Choisir ma propriété',exact:true}).count(),1);
 assert.equal(errors.length,0,errors.join('\n'));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await context.close();console.log('PASS mobile '+width+': whole orb, keyboard, mic, single winner, empty/error, address gate, idempotent request.');
}}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
