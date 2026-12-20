import { expect, it, vi } from "vitest";
import { paintingTimes, zonedWallTime } from "@/services/bookingSlotEngine";
vi.mock("@/integrations/supabase/client", () => ({supabase:{}}));
const slot = (day:number,hour:number,minute=0) => ({start:zonedWallTime(2027,1,day,hour,minute)});
it("shows one full hour per date, sorted across pages", () => {
  const dates = [7,8,9,10,11,12];
  const choices = dates.flatMap(d => [slot(d,8,30),slot(d,9),slot(d,13),slot(d,8,15)]);
  expect(paintingTimes(choices.reverse())).toEqual(dates.map(d => slot(d,13)));
});
it("uses half hours only as a last resort on that date", () => {
  expect(paintingTimes([slot(7,8,30),slot(7,9),slot(8,10,30),slot(8,11,45),slot(9,9,15)]))
    .toEqual([slot(7,9),slot(8,10,30)]);
});
