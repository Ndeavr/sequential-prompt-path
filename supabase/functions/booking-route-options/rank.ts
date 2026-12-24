export type Stop = { start:number; end:number; place?:string; before?:number; after?:number };
const day = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"});
const clock = new Intl.DateTimeFormat("en-GB",{timeZone:"America/Toronto",hour:"2-digit",minute:"2-digit"});
const preferred = new Set(["11:00","13:00","15:00","17:00"]);
const minute = 60000;
export async function rank(starts:number[], visits:Stop[], duration:number, before:number, after:number,
  padding:number, limit:number|null, destination:string, route:(a:string,b:string)=>Promise<number|null>, check?:(date:string)=>{allowed:boolean;limit:number|null}) {
  const sorted = [...visits].sort((a,b)=>a.start-b.start);
  const results:{start:number; cost:number; fixed:boolean; date:string}[]=[];
  for (const start of new Set(starts)) {
    const end=start+duration*minute, date=day.format(start);
    const policy=check?.(date);
    if(policy&&!policy.allowed)continue;
    const max=policy?policy.limit:limit;
    if (sorted.some(v=>start-(before+padding)*minute < v.end+(v.after??0)*minute &&
      end+after*minute > v.start-(v.before??0)*minute)) continue;
    const prev=sorted.filter(v=>v.end<=start && day.format(v.end)===date).sort((a,b)=>b.end-a.end)[0];
    const next=sorted.find(v=>v.start>=end && day.format(v.start)===date);
    // On an empty day there is no inter-visit trip or location to look up.
    if (!prev && !next) {
      results.push({start,date,cost:0,fixed:preferred.has(clock.format(start))});
      continue;
    }
    // A private busy block has no usable origin. Do not infer its address.
    if ((prev&&!prev.place)||(next&&!next.place)) continue;
    const incoming=prev ? await route(prev.place!,destination) : 0;
    const outgoing=next ? await route(destination,next.place!) : 0;
    if (incoming===null||outgoing===null || (max!==null&&Math.max(incoming,outgoing)>max)) continue;
    if (prev && start-prev.end < (before+(prev.after??0)+Math.max(padding,incoming))*minute) continue;
    if (next && next.start-end < (after+(next.before??0)+Math.max(padding,outgoing))*minute) continue;
    const direct=prev&&next ? await route(prev.place!,next.place!) : 0;
    if (direct===null) continue;
    results.push({start,date,cost:Math.max(0,incoming+outgoing-direct),fixed:preferred.has(clock.format(start))});
  }
  results.sort((a,b)=>a.cost-b.cost || Number(b.fixed)-Number(a.fixed) || a.start-b.start);
  const ordered:number[]=[];
  while(results.length){
    const days=new Set<string>();
    while(days.size<3&&results.length){
      const i=results.findIndex(v=>!days.has(v.date));
      const [s]=results.splice(i<0?0:i,1);
      days.add(s.date);
      ordered.push(s.start);
      // Do not offer overlapping versions of the same visit on another page.
      for(let j=results.length-1;j>=0;j--)
        if(Math.abs(results[j].start-s.start)<duration*minute)results.splice(j,1);
      if(ordered.length%3===0) break;
    }
  }
  return ordered;
}

export interface Override {id:string; starts_on:string; ends_on:string; kind:"distance"|"fourth"; minutes:number|null}
export function windowRule(list:Override[],date:string,count:number,cap:number,normal:number|null){
  const active=list.filter(r=>r.starts_on<=date&&date<=r.ends_on);
  const distance=active.filter(r=>r.kind==="distance");
  const fourth=active.filter(r=>r.kind==="fourth");
  const limits=distance.map(r=>r.minutes??Infinity);
  if(!limits.length) limits.push(normal??Infinity);
  if(fourth.length&&count===3) limits.push(...fourth.map(r=>r.minutes??0));
  const max=Math.min(...limits);
  return {ids:active.map(r=>r.id).sort(),limit:isFinite(max)?max:null,
    allowed:count<(fourth.length?Math.min(4,cap===3?4:cap):cap)};
}
