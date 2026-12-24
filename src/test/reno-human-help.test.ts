import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const html=readFileSync('public/reno-bulles/index.html','utf8');
const start=html.indexOf('<aside id="humanHelp"');
const markup=html.slice(start,html.indexOf('<script>',start));
const script=html.slice(html.indexOf('<script>',start)+8,html.indexOf('</script>',start));
let shown: ReturnType<typeof vi.fn>;
let hidden: ReturnType<typeof vi.fn>;
let funnel: ReturnType<typeof vi.fn>;
const listeners: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]>=[];
function boot(){
 document.body.innerHTML=markup+'<input aria-label="Réponse"><div id="crystal" data-state="idle"></div>';
 const panel=document.getElementById('humanHelp')!;
 shown=vi.fn();hidden=vi.fn();funnel=vi.fn();
 Object.assign(panel,{showPopover:shown,hidePopover:hidden});
 Object.assign(window,{renoFunnel:funnel,claraCampaignEnglish:false});
 new Function(script)();
 return panel;
}
beforeEach(()=>{
 vi.useFakeTimers();sessionStorage.clear();history.replaceState(null,'','/conversation');
 const query=document.querySelector.bind(document),add=document.addEventListener.bind(document);
 // jsdom has no Popover API; Chromium verifies the real native selector and dismissal below.
 vi.spyOn(document,'querySelector').mockImplementation(selector=>query(selector.replace(':popover-open,','')));
 vi.spyOn(document,'addEventListener').mockImplementation((name,handler,options)=>{
  listeners.push([name,handler,options]);add(name,handler,options);
 });
});
afterEach(()=>{
 for(const [name,handler,options] of listeners.splice(0))document.removeEventListener(name,handler,options);
 vi.restoreAllMocks();vi.clearAllTimers();vi.useRealTimers();document.body.innerHTML='';
});
describe('Existing Réno-Bulles phone help',()=>{
 it('offers help after exactly 20 seconds idle, not 15',()=>{
  boot();vi.advanceTimersByTime(19999);expect(shown).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(shown).toHaveBeenCalledTimes(1);
  expect(funnel).toHaveBeenCalledExactlyOnceWith('phone_help_shown');
 });
 it('resets inactivity on user interaction',()=>{
  boot();vi.advanceTimersByTime(19000);document.dispatchEvent(new Event('pointerdown'));
  vi.advanceTimersByTime(19999);expect(shown).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(shown).toHaveBeenCalledTimes(1);
 });
 it('never interrupts a focused answer, then waits 20 seconds after blur',()=>{
  boot();document.querySelector('input')!.focus();vi.advanceTimersByTime(40000);
  expect(shown).not.toHaveBeenCalled();document.querySelector('input')!.blur();
  vi.advanceTimersByTime(19999);expect(shown).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(shown).toHaveBeenCalledTimes(1);
 });
 it('does not cover an authentication dialog',()=>{
  boot();const dialog=document.createElement('dialog');dialog.open=true;document.body.append(dialog);
  vi.advanceTimersByTime(40000);expect(shown).not.toHaveBeenCalled();
  dialog.remove();document.dispatchEvent(new Event('pointerdown'));vi.advanceTimersByTime(20000);
  expect(shown).toHaveBeenCalledTimes(1);
 });
 it('does not interrupt a voice turn or the address gate',()=>{
  boot();document.getElementById('crystal')!.dataset.state='listening';
  vi.advanceTimersByTime(20000);expect(shown).not.toHaveBeenCalled();
  document.getElementById('crystal')!.dataset.state='idle';history.replaceState(null,'','#address');
  vi.advanceTimersByTime(20000);expect(shown).not.toHaveBeenCalled();
 });
 it('shows only once per session, including reload',()=>{
  boot();vi.advanceTimersByTime(20000);expect(shown).toHaveBeenCalledTimes(1);
  boot();vi.advanceTimersByTime(60000);expect(shown).not.toHaveBeenCalled();
  expect(funnel).not.toHaveBeenCalled();
 });
 it('tracks a call click separately without lead, appointment or network calls',()=>{
  const panel=boot();const network=vi.spyOn(window,'fetch');vi.advanceTimersByTime(20000);
  expect(panel.querySelector('a')!.getAttribute('href')).toBe('tel:4503286776');
  panel.querySelector('a')!.addEventListener('click',e=>e.preventDefault());
  panel.querySelector('a')!.click();panel.querySelector('a')!.click();
  expect(funnel.mock.calls).toEqual([['phone_help_shown'],['phone_help_call']]);
  expect(hidden).toHaveBeenCalledTimes(1);expect(network).not.toHaveBeenCalled();network.mockRestore();
 });
});