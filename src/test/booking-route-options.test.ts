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
