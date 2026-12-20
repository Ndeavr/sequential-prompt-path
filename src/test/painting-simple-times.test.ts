import { expect, it, vi } from "vitest";
import { paintingTimes, zonedWallTime, zonedParts } from "@/services/bookingSlotEngine";
vi.mock("@/integrations/supabase/client", () => ({supabase:{}}));
const slot = (hour:number, minute:number) => ({start:zonedWallTime(2027,1,7,hour,minute)});
it("keeps three distinct initial choices and every other half-hour start", () => {
  const day = Array.from({length:43},(_,i) => slot(8+Math.floor(i/4),i%4*15));
  const result = paintingTimes(day);
  expect(result.slice(0,3).map(s => zonedParts(s.start).hour)).toEqual([11,13,17]);
  expect(new Set(result)).toEqual(new Set(day.filter((_,i) => i%2===0)));
});
it("never rounds an unavailable time or duplicates a choice", () => {
  const half=slot(9,30);
  expect(paintingTimes([slot(9,15),half,half,slot(9,45)])).toEqual([half]);
  expect(paintingTimes([slot(8,45)])).toEqual([]);
});
