import { useState } from 'react';
import type { SlotCandidate } from '@/services/bookingSlotEngine';
import './reel.css';

let audio: AudioContext | undefined;
export function reelTone(success = false) {
  try {
    if (localStorage.getItem('unpro-choice-sound') === 'off') return;
    const ctx = audio ??= new AudioContext();
    void ctx.resume().catch(() => {});
    (success ? [523,659,784,1047] : [760]).forEach((hz,i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const t = ctx.currentTime + i * .125;
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(.065,t+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,t+(success ? .48 : .16));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t+.5);
    });
  } catch { /* Booking remains available without audio. */ }
}

export function ReelClara({done=false}:{done?:boolean}) {
  return <div aria-hidden="true" className="rb-host">
    <div className="rb-avatar"><svg width="32" height="22" viewBox="0 0 40 26" fill="white">
      <rect x="5" y="1" width="6" height="12" rx="3"/><rect x="29" y="1" width="6" height="12" rx="3"/>
      <path d="M10 17Q20 29 30 17" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    </svg>Clara</div>
    {done && Array.from({length:42},(_,i)=><span key={i} style={{left:(i*37%100)+'%', animationDelay:(i%9)*.055+'s',background:['#58efcf','#ffbd69','#947dfc'][i%3]}}/>)}
  </div>;
}

const zone = 'America/Toronto';
const dayKey = (date:Date) => date.toLocaleDateString('sv-SE',{timeZone:zone});
const clock = (date:Date) => date.toLocaleTimeString('fr-CA',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).replace(/ h 00$/, ' h');

export function ReelCalendar({slots,title,onSelect,english=false}:{
  english?:boolean;slots:SlotCandidate[];title:string;onSelect:(slot:SlotCandidate)=>void;
}) {
  const [day,setDay] = useState('');
  const [stamp,setStamp] = useState<number>();
  if (!slots.length) return null;
  const locale = english ? 'en-CA' : 'fr-CA';
  const active = slots.some(s=>dayKey(s.start)===day) ? day : dayKey(slots[0].start);
  const options = slots.filter(s=>dayKey(s.start)===active);
  const selected = options.find(s=>+s.start===stamp);
  const start = new Date(active+'T12:00:00Z');
  const days = Array.from({length:7},(_,i)=>new Date(+start+(i-start.getUTCDay())*86400000));
  const otherWeeks = [...new Set(slots.map(s=>dayKey(s.start)))].filter(d=>!days.some(x=>dayKey(x)===d));
  function pickDay(d:string){setDay(d);setStamp(undefined);reelTone();}
  return <section className="rb-book">
    <h2>{english?'Pick a date and time':'Choisissez une plage horaire'}</h2>
    <ReelClara/>
    <div className="rb-sheet">
      <strong>{title}</strong>
      <h3>{start.toLocaleDateString(locale,{timeZone:zone,month:'long',year:'numeric'})}</h3>
      <div className="rb-week">{days.map((d,i)=>{
        const k=dayKey(d);
        return <button type="button" key={k} disabled={!slots.some(s=>dayKey(s.start)===k)}
          aria-pressed={active===k} aria-label={d.toLocaleDateString(locale,{timeZone:zone,dateStyle:'full'})}
          onClick={()=>pickDay(k)}>{d.toLocaleDateString(locale,{timeZone:zone,weekday:'short'}).replace('.','')}<b>{d.getUTCDate()}</b></button>;
      })}</div>
      {otherWeeks.map(k=><button type="button" className="rb-other" key={k} onClick={()=>pickDay(k)}>
        {new Date(k+'T12:00:00Z').toLocaleDateString(locale,{timeZone:zone,day:'numeric',month:'long'})}
      </button>)}
      <h4>{english?'Available times · Eastern':'Heures disponibles · Québec'}</h4>
      <div className="rb-times">{options.map(s=><button type="button" key={+s.start} aria-pressed={s===selected}
        onClick={()=>{setStamp(+s.start);reelTone();}}>{english?s.start.toLocaleTimeString(locale,{timeZone:zone,hour:'numeric',minute:'2-digit'}):clock(s.start)}</button>)}</div>
      <button className="rb-next" type="button" disabled={!selected} onClick={()=>{if(selected){reelTone();onSelect(selected);}}}>{english?'Continue':'Continuer'}</button>
    </div>
  </section>;
}
