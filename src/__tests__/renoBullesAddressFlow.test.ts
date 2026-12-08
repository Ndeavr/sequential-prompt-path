// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const HANDOFF='reno-address-handoff-v1';
const DIALOGUE='clara-dialogue-v1';
const SESSION='sb-clmaqdnphbndvmmqvpff-auth-token';
const owner='synthetic-owner';
const nonce='11111111-2222-4333-8444-555555555555';
const qualified={history:[{role:'user',content:'Isoler mon entretoit'},{role:'assistant',content:'Quand?'},{role:'user',content:'Cet hiver'},{role:'assistant',content:'Choisissez votre propriété.'}],facts:{service:'isolation',city:'Laval',surface:'entretoit',material:'fibre de verre',timing:'cet hiver'},reply:'Choisissez votre propriété.',choices:[{label:'Choisir ma propriété',value:'matchAddress'}],ready:true};
const existing={id:'p-existing',address:'12 Rue Exemple',city:'Laval'};
const other={id:'p-other',address:'34 Rue Exemple',city:'Terrebonne'};

function harness(){
 const body=document.createElement('div');
 const nodes=new Map<string,HTMLElement>();
 const get=(id:string)=>{if(id==='dockBody')return body;if(!nodes.has(id))nodes.set(id,document.createElement('div'));return nodes.get(id)!;};
 const assign=vi.fn(), resume=vi.fn(), turn=vi.fn();
 const state={props:[] as typeof existing[],profile:[] as {address_line_1?:string;city?:string}[],fail:false};
 const fetch=vi.fn(async (url:string,opts?:RequestInit)=>{
  if(opts?.method && opts.method!=='GET')throw Error('Unexpected network write: '+url);
  if(state.fail) return {ok:false,status:500};
  if(url.includes('/properties?'))return {ok:true,status:200,json:async()=>state.props};
  if(url.includes('/profiles?'))return {ok:true,status:200,json:async()=>state.profile};
  throw Error('Unexpected network request: '+url);
 });
 class AudioStub {paused=true;pause(){}play(){return Promise.resolve();}}
 const doc={querySelector:()=>null,createElement:(tag:string)=>document.createElement(tag),readyState:'loading'};
 const c:Record<string,any>={
  document:doc,Audio:AudioStub,sessionStorage,localStorage,location:{hash:'',pathname:'/reno-bulles',assign},history:{replaceState:vi.fn()},
  addEventListener:vi.fn(),removeEventListener:vi.fn(),requestAnimationFrame:vi.fn(),setTimeout,clearTimeout,Date,
  crypto:{randomUUID:()=>nonce},fetch,get,dockPanel:()=>{body.replaceChildren();return body;},dockDialog:{open:false,close:vi.fn()},
  dialogue:structuredClone(qualified),home:null,saveDialogue:()=>sessionStorage.setItem(DIALOGUE,JSON.stringify(c.dialogue)),
  normalize:(s:string)=>String(s||'').toLowerCase().trim(),runClaraTurn:turn,turnController:null,resumeRenoSearch:resume,
  showPage:vi.fn(),stopVoiceCapture:vi.fn(),actionsByProfile:{}
 };
 c.window=c;c.top=c;
 const context=createContext(c);
 runInContext(readFileSync('public/reno-bulles/address-gate.js','utf8'),context);
 return {c,state,body,assign,resume,turn,fetch};
}
function login(){localStorage.setItem(SESSION,JSON.stringify({access_token:'synthetic-only',user:{id:owner},expires_at:Date.now()/1000+3600}));}
function click(body:HTMLElement,label:string){const b=Array.from(body.querySelectorAll('button')).find(b=>b.textContent?.includes(label));expect(b).toBeDefined();b!.click();}
beforeEach(()=>{sessionStorage.clear();localStorage.clear();});
describe('actual static Réno-Bulles address gate (no real network)',()=>{
 it('new homeowner: preserves all answers before entering the canonical authentication bridge',async()=>{
  const h=harness();await h.c.openAddressGate();click(h.body,'Me connecter');
  expect(h.fetch).not.toHaveBeenCalled();
  expect(h.assign).toHaveBeenCalledWith('/reno-bulles/profile?source=unpro&flow=address&mode=choose&request='+nonce);
  expect(JSON.parse(sessionStorage.getItem(DIALOGUE)!)).toEqual(qualified);
  expect(JSON.parse(sessionStorage.getItem(HANDOFF)!)).toMatchObject({request:nonce,mode:'choose'});
 });
 it('existing active property: selects without an insert or a new Clara question',async()=>{
  login();const h=harness();h.state.props=[existing];await h.c.openAddressGate();click(h.body,'12 Rue Exemple');
  expect(h.c.home).toMatchObject({propertyId:existing.id,city:'Laval',confirmedLocation:true,ownerId:owner});
  expect(h.c.dialogue.history).toEqual(qualified.history);
  expect(h.c.dialogue.facts).toEqual({...qualified.facts,confirmedLocation:true});
  expect(h.resume).toHaveBeenCalledTimes(1);expect(h.turn).not.toHaveBeenCalled();
  expect(h.fetch.mock.calls.every(([,opts])=>!opts?.method||opts.method==='GET')).toBe(true);
 });
 it('profile-only address: prefills the canonical writer without using a fake property id',async()=>{
  login();const h=harness();h.state.profile=[{address_line_1:existing.address,city:existing.city}];await h.c.openAddressGate();click(h.body,'12 Rue Exemple');
  expect(h.assign).toHaveBeenCalledWith(expect.stringContaining('mode=add'));
  expect(JSON.parse(sessionStorage.getItem(HANDOFF)!)).toMatchObject({mode:'add',ownerId:owner,address:existing.address,city:existing.city});
  expect(h.c.home).toBeNull();expect(h.resume).not.toHaveBeenCalled();
 });
 it('other address: returns through the canonical writer, then selects the persisted owned property',async()=>{
  login();const h=harness();h.state.props=[existing];await h.c.openAddressGate();click(h.body,'Autre adresse');
  const handoff=JSON.parse(sessionStorage.getItem(HANDOFF)!);
  expect(handoff.mode).toBe('add');
  sessionStorage.setItem(HANDOFF,JSON.stringify({...handoff,selectedPropertyId:other.id}));
  h.state.props=[other,existing];await h.c.openAddressGate();
  expect(h.c.home).toMatchObject({propertyId:other.id,city:'Terrebonne'});
  expect(h.c.dialogue.facts).toEqual({...qualified.facts,city:'Terrebonne',confirmedLocation:true});
  expect(h.c.dialogue.history).toEqual(qualified.history);
  expect(h.resume).toHaveBeenCalledTimes(1);expect(h.turn).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(HANDOFF)).toBeNull();
 });
 it('does not select a returned property missing from the authenticated active list',async()=>{
  login();const h=harness();h.state.props=[existing];
  sessionStorage.setItem(HANDOFF,JSON.stringify({request:nonce,mode:'add',ownerId:owner,expires:Date.now()+60000,selectedPropertyId:'foreign'}));
  await h.c.openAddressGate();expect(h.body.textContent).toContain('ne peut pas être sélectionnée');expect(h.resume).not.toHaveBeenCalled();
 });
 it('keeps answers and the handoff when the authenticated read fails',async()=>{
  login();const h=harness();h.state.fail=true;
  sessionStorage.setItem(HANDOFF,JSON.stringify({request:nonce,mode:'add',ownerId:owner,expires:Date.now()+60000,selectedPropertyId:other.id}));
  await h.c.openAddressGate();expect(h.body.textContent).toContain('Impossible de lire');
  expect(h.c.dialogue).toEqual(qualified);expect(sessionStorage.getItem(HANDOFF)).not.toBeNull();expect(h.resume).not.toHaveBeenCalled();
 });
});

describe('actual Clara engine, isolated matcher',()=>{
 function engine(ready=true){
  sessionStorage.setItem(DIALOGUE,JSON.stringify({...qualified,ready,choices:ready?qualified.choices:[{label:'Cet hiver',value:'Cet hiver'}],reply:ready?qualified.reply:'Quand souhaitez-vous commencer?'}));
  const nodes=new Map<string,HTMLElement>(),get=(id:string)=>{if(!nodes.has(id)){const e=document.createElement('div');if(id==='publicProfile')e.hidden=true;nodes.set(id,e);}return nodes.get(id)!;};
  const requestRenoMatch=vi.fn(async()=>({status:'matched',reply:'Entrepreneur compatible.',match:{id:'synthetic-pro',name:'Pro exemple',score:91}}));
  const fetch=vi.fn(async()=>{throw Error('No Clara turn or real network permitted');});
  const noop=()=>{};
  const c:Record<string,any>={
   document,sessionStorage,localStorage,get,fetch,requestRenoMatch,Date,structuredClone,AbortController,setTimeout,clearTimeout,
   requestAnimationFrame:noop,service:{value:''},city:{value:''},budget:{value:''},delay:{value:''},cities:['Laval','Terrebonne'],map:get('map'),filters:document.createElement('form'),
   reduced:{matches:true},home:{city:'Terrebonne',propertyId:other.id,confirmedLocation:true},normalize:(s:string)=>String(s||'').toLowerCase().trim(),
   render:noop,markFeatured:noop,restoreShare:noop,showPage:noop,ask:noop,syncMotion:noop,submitClaraAnswer:noop,claraHandoffUrl:noop,dockCurrent:noop,recordWork:noop,stopClaraSpeech:noop,
   recording:null,currentRecognition:null,spoken:false,claraVoicePaused:true,actionsByProfile:{},lastProfile:null
  };
  c.window=c;
  const ctx=createContext(c);
  runInContext(readFileSync('public/reno-bulles/clara-engine.js','utf8'),ctx);
  runInContext("dialogue.facts={...dialogue.facts,city:'Terrebonne',confirmedLocation:true}",ctx);
  return {c,ctx,requestRenoMatch,fetch};
 }
 it('resumes a qualified search using the same facts and history, without another qualification turn',async()=>{
  const h=engine();await h.c.resumeRenoSearch();
  expect(h.requestRenoMatch).toHaveBeenCalledTimes(1);
  expect(h.requestRenoMatch).toHaveBeenCalledWith({...qualified.facts,city:'Terrebonne',confirmedLocation:true});
  expect(h.fetch).not.toHaveBeenCalled();
  const result=JSON.parse(sessionStorage.getItem(DIALOGUE)!);
  expect(result.history.filter((m:any)=>m.role==='user')).toEqual(qualified.history.filter(m=>m.role==='user'));
  expect(result.facts.surface).toBe('entretoit');expect(result.reply).toBe('Entrepreneur compatible.');
 });
 it('retains the current question if qualification was not finished',async()=>{
  const h=engine(false);await h.c.resumeRenoSearch();
  expect(h.requestRenoMatch).not.toHaveBeenCalled();expect(h.fetch).not.toHaveBeenCalled();
  expect(JSON.parse(sessionStorage.getItem(DIALOGUE)!).reply).toBe('Quand souhaitez-vous commencer?');
 });
});
