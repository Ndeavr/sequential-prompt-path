import { describe, expect, it } from "vitest";
import { assessClara, type Dimensions, type RegulatoryCheck } from "../../supabase/functions/_shared/reputationRegulatory";
const solution={neq:"1175426817",rbq:"5788-9388-01"};
const isr={neq:"1178224227",rbq:"5834-9101-01"};
const now=Date.parse("2026-12-28T12:00:00Z");
// Synthetic evidence and dimensions for logic tests ONLY, not real findings.
const dimensions:Dimensions={quality:5,priceAndCommitments:4,aftercare:3,professionalism:4,timing:5};
const fixture=(authority:"RBQ"|"OPC",identity=solution):RegulatoryCheck=>({identity,authority,observedAt:"2026-12-27T12:00:00Z",sourceUrl:authority==="RBQ"?"https://www.rbq.gouv.qc.ca/registre":"https://www.opc.gouv.qc.ca/actualite/",usageAuthorized:true,status:"verified_no_known_action"});
describe("Clara legal evidence gate",()=>{
 it("real business identities, no authorized source data: both remain pending",()=>{
  for(const id of [solution,isr])expect(assessClara(id,[],null,now)).toEqual({status:"pending",score:null,missing:["RBQ","OPC","dimensions"]});
 });
 it("does not attach similar-name business record to ISR",()=>{
  expect(assessClara(isr,[fixture("RBQ"),fixture("OPC")],dimensions,now).score).toBeNull();
 });
 it("does not attach records from another NEQ",()=>{
  expect(assessClara(solution,[fixture("RBQ",{...solution,neq:"1174795691"}),fixture("OPC")],dimensions,now).score).toBeNull();
 });
 it("requires authorized, fresh data and excludes the restricted OPC tool",()=>{
  expect(assessClara(solution,[fixture("RBQ"),{...fixture("OPC"),sourceUrl:"https://www.opc.gouv.qc.ca/se-renseigner/"}],dimensions,now).score).toBeNull();
  expect(assessClara(solution,[fixture("RBQ"),{...fixture("OPC"),usageAuthorized:false}],dimensions,now).score).toBeNull();
  expect(assessClara(solution,[{...fixture("RBQ"),observedAt:"2026-01-01"},fixture("OPC")],dimensions,now).score).toBeNull();
 });
 it("historical actions trigger review, not an unsupported score or current suspension",()=>{
  expect(assessClara(solution,[{...fixture("RBQ"),status:"historical_action"},fixture("OPC")],dimensions,now).status).toBe("review_required");
 });
 it("weighted score only when all checks and dimensions are present",()=>{
  expect(assessClara(solution,[fixture("RBQ"),fixture("OPC")],dimensions,now).score).toBe(4.2);
  expect(assessClara(solution,[fixture("RBQ"),fixture("OPC")],null,now).score).toBeNull();
 });
});
