import {expect,it} from "vitest";
import {rank} from "../../supabase/functions/booking-route-options/rank";
const min=60000, day=1440*min, a=Date.parse("2026-12-21T16:00:00Z");
const prev={start:a-120*min,end:a-60*min,place:"Laval",after:10};
const next={start:a+120*min,end:a+180*min,place:"Montréal",before:10};
it("offers distinct days, preferred times and no repeats",async()=>{
 const slots=Array.from({length:6},(_,i)=>a+i*day);
 expect(await rank([a-15*min,...slots,a],[],60,0,0,0,null,"x",async()=>0)).toEqual(slots);
});
it("checks both legs, buffers and limits",async()=>{
 for(const minutes of [null,31,55]) expect(await rank([a],[prev,next],60,10,10,0,30,"x",async()=>minutes)).toEqual([]);
 expect(await rank([a],[prev,next],60,10,10,0,null,"x",async()=>41)).toEqual([]);
 expect(await rank([a],[prev,next],60,10,10,0,30,"x",async()=>20)).toEqual([a]);
 expect(await rank([a],[{...prev,place:undefined}],60,0,0,0,null,"x",async()=>0)).toEqual([]);
});
it("prioritizes the smaller detour",async()=>{
 const second={...prev,start:prev.start+day,end:prev.end+day,place:"near"};
 expect(await rank([a,a+day],[prev,second],60,0,0,0,null,"x",async origin=>origin==="near"?5:30)).toEqual([a+day,a]);
});

import {statedAvailability, fitsAvailability} from "../lib/bookingSuggestions";
it("skips route calls on a free day even with a travel limit",async()=>{
 const slots=await rank([a],[],60,15,15,15,10,"x",async()=>{throw Error("unexpected routing")});
 expect(slots).toEqual([a]);
});
it("recognizes restrictions and applies Quebec local time",()=>{
 expect(statedAvailability("Pas avant 5h, fin de semaine seulement")).toEqual({earliest:"17:00",weekend:true});
 expect(statedAvailability("pas avant 5h du matin").earliest).toBe("05:00");
 expect(statedAvailability("pas avant 17 h 30").earliest).toBe("17:30");
 expect(fitsAvailability(new Date("2026-12-25T22:00:00Z"),"17:00",true)).toBe(false);
 expect(fitsAvailability(new Date("2026-12-26T21:59:00Z"),"17:00",true)).toBe(false);
 expect(fitsAvailability(new Date("2026-12-26T22:00:00Z"),"17:00",true)).toBe(true);
 expect(fitsAvailability(new Date("2026-12-28T00:00:00Z"),"17:00",true)).toBe(true);
});
