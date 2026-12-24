import { expect, it, vi } from "vitest";
import { paintingTimes, paintingRouteOptions, zonedWallTime } from "@/services/bookingSlotEngine";
const invoke = vi.hoisted(()=>vi.fn());
vi.mock("@/integrations/supabase/client", () => ({supabase:{functions:{invoke}}}));
const slot = (day:number,hour:number,minute=0) => ({start:zonedWallTime(2027,1,day,hour,minute)});
it("starts with different dates, then offers the other half-day", () => {
  const dates = [7,8,9,10,11,12];
  const choices = dates.flatMap(d => [slot(d,8,30),slot(d,9),slot(d,13),slot(d,8,15)]);
  const result=paintingTimes(choices.reverse());
  expect(result.slice(0,3)).toEqual(dates.slice(0,3).map(d => slot(d,13)));
  expect(result.slice(3,6)).toEqual(dates.slice(0,3).map(d => slot(d,9)));
  expect(result).toHaveLength(12);
});
it("uses half hours only as a last resort on that date", () => {
  expect(paintingTimes([slot(7,8,30),slot(7,9),slot(8,10,30),slot(8,11,45),slot(9,9,15)]))
    .toEqual([slot(7,9),slot(8,10,30)]);
});

it("keeps the route order, ignores unknown starts and avoids overlaps",async()=>{
  const slots=[slot(7,11),slot(7,12),slot(7,15),slot(8,13)].map(s=>({...s,end:new Date(+s.start+5400000),
    label:"",score:0,badges:[],travelMinutes:0,isRecommended:false}));
  const input={dateFrom:slots[0].start,dateTo:slots[3].end,contractorId:"demo",appointmentTypeId:"visit",visitCity:"Laval",paintingAddress:"fixture"};
  invoke.mockResolvedValue({data:{starts:[+slots[3].start,1,+slots[0].start,+slots[1].start,+slots[2].start]}});
  expect(await paintingRouteOptions(input,slots)).toEqual([slots[3],slots[0],slots[2]]);
  invoke.mockResolvedValue({data:{starts:[]}});
  expect(await paintingRouteOptions(input,slots)).toEqual([]);
});
