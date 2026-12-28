import { describe, expect, it } from "vitest";
import { summarizeReviews } from "../../supabase/functions/_shared/reputationSample";
describe("review sample evidence",()=>{
  it("refuses empty or missing corpus",()=>{expect(summarizeReviews([])).toBeNull();expect(summarizeReviews([{rating:5}])).toBeNull();});
  it("counts only observable data without invented scores",()=>{
    const r=summarizeReviews([{review_id:"1",rating:5,snippet:"Qualité du travail"},{review_id:"1",rating:1,snippet:"Duplicate id"},{review_id:"2",rating:1,snippet:"Retard communication"},{review_id:"3",snippet:"Qualité du travail"}]);
    expect(r?.textCount).toBe(3);expect(r?.ratedCount).toBe(2);expect(r?.sampleAverage).toBe(3);expect(r?.identicalTexts).toBe(1);
    expect(r?.mentions.find(x=>x.topic==="quality")?.count).toBe(2);
  });
  it("flags insufficient evidence",()=>expect(summarizeReviews([{snippet:"Bon service",rating:5}])?.sufficient).toBe(false));
});
