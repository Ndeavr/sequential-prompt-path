import {expect,it,vi} from "vitest";
vi.mock("@/integrations/supabase/client",()=>({supabase:{}}));
import {dictate,initialPolicy,validPolicy} from "@/services/estimatePolicy";

it("prépare la dictée sans ouvrir le dimanche ni accepter un quatrième sans trajet",()=>{
  const p=dictate(initialPolicy,"Soumission de 90 minutes, marge de 20 minutes après, pas plus de trois par jour, quatre si rapprochés, jamais le vendredi soir, jamais le dimanche");
  expect(p.timing).toMatchObject({duration_minutes:90,buffer_after_minutes:20,buffer_before_minutes:15,max_daily_count:3});
  expect(p.hours[4].end_time).toBe("17:00");
  expect(p.hours[6].is_active).toBe(false);
  expect(initialPolicy.hours[4].end_time).toBe("20:00");
  expect(validPolicy(p)).toBe(true);
});
it("limite les heures sans modifier les autres journées",()=>{
  const p=dictate(initialPolicy,"Samedi de 9 h à 14 h. Maximum deux soirs par semaine.");
  expect(p.hours[5]).toMatchObject({start_time:"09:00",end_time:"14:00",is_active:true});
  expect(p.hours[0]).toEqual(initialPolicy.hours[0]);
  expect(validPolicy(dictate(p,"maximum 0 par jour"))).toBe(false);
});
