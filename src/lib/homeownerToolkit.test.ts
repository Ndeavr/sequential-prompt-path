import { describe, expect, it } from "vitest";
import { numberInput,mortgage,ownership,transferDuty,annualTaxDifference,estimate,listingUrl,normalize,existingTools } from "./homeownerToolkit";
describe("homeowner toolkit local calculations",()=>{
 it("preserves unknown vs zero",()=>{expect(numberInput("")).toBeNull();expect(numberInput("0")).toBe(0);expect(numberInput("-2")).toBeNull();expect(numberInput("1,5")).toBe(1.5);});
 it("uses Canadian nominal semiannual mortgage calculation",()=>{expect(mortgage(400000,5,25)).toBeCloseTo(2326.42,2);expect(mortgage(120000,0,10)).toBe(1000);expect(mortgage(1,5,0)).toBeNull();});
 it("does not accept impossible down payments",()=>{expect(ownership(100000,100000,5,25,1200,200)).toBe(300);expect(ownership(100000,100001,5,25,0,0)).toBeNull();});
 it("applies provided progressive brackets only",()=>{expect(transferDuty(400000,[{cap:60000,percent:0.5},{cap:300000,percent:1},{cap:null,percent:1.5}])).toBe(4200);expect(transferDuty(400000,[{cap:60000,percent:1}])).toBeNull();expect(transferDuty(1,[{cap:3,percent:1},{cap:2,percent:1},{cap:null,percent:1}])).toBeNull();});
 it("returns a signed tax difference",()=>{expect(annualTaxDifference(500000,450000,0.8)).toBe(400);expect(annualTaxDifference(450000,500000,0.8)).toBe(-400);});
 it("estimates from user-entered rates and validates the range",()=>{expect(estimate(100,2,3,100,10)?.map(Math.round)).toEqual([330,440]);expect(estimate(100,3,2,0,0)).toBeNull();});
 it("validates listing domains and rejects credentials and spoofed hosts",()=>{expect(listingUrl("https://www.centris.ca/fr/a-vendre")).not.toBeNull();expect(listingUrl("https://centris.ca.example.org/a")).toBeNull();expect(listingUrl("https://user@centris.ca/a")).toBeNull();expect(listingUrl("javascript:alert(1)")).toBeNull();});
 it("normalizes accents and has unique route targets",()=>{expect(normalize("ÉVALUATION")).toBe("evaluation");expect(new Set(existingTools.map(t=>t[2])).size).toBe(existingTools.length);});
});
