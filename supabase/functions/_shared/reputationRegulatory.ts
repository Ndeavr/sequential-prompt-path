// Regulatory evidence is independent of Google ratings. This module accepts only
// server-reviewed evidence; never forward user/Google text as regulatory evidence.
export const CLARA_WEIGHTS = {quality:30,priceAndCommitments:25,aftercare:20,professionalism:15,timing:10} as const;
export type Dimensions = Record<keyof typeof CLARA_WEIGHTS,number>;
export type Identity = {neq:string; rbq:string};
export type RegulatoryCheck = {identity:Identity; authority:"RBQ"|"OPC"; observedAt:string; sourceUrl:string; usageAuthorized:boolean; status:"verified_no_known_action"|"active_restriction"|"historical_action"|"unresolved"|"not_applicable"};
export type ClaraAssessment = {status:"pending"|"review_required"|"eligible_for_score"; score:number|null; missing:("identity"|"RBQ"|"OPC"|"dimensions")[]};
const sameIdentity=(a:Identity,b:Identity)=>/^\d{10}$/.test(a.neq)&&/^\d{4}-\d{4}-\d{2}$/.test(a.rbq)&&a.neq===b.neq&&a.rbq===b.rbq;
function validCheck(c:RegulatoryCheck,identity:Identity,now:number){
  if(!c.usageAuthorized||!sameIdentity(identity,c.identity))return false;
  const at=Date.parse(c.observedAt);if(!Number.isFinite(at)||at>now||now-at>30*86400000)return false;
  try {const url=new URL(c.sourceUrl);const host=url.hostname;return url.protocol==="https:"&&!url.username&&!url.password&&(c.authority==="RBQ"?(host==="rbq.gouv.qc.ca"||host.endsWith(".rbq.gouv.qc.ca")):(host==="opc.gouv.qc.ca"||host.endsWith(".opc.gouv.qc.ca")))&&!(c.authority==="OPC"&&url.pathname.includes("/se-renseigner"));}catch{return false;}
}
export function assessClara(identity:Identity|null,checks:readonly RegulatoryCheck[],dimensions:Dimensions|null,now=Date.now()):ClaraAssessment{
  const missing:ClaraAssessment["missing"]=[];
  if(!identity||!sameIdentity(identity,identity))missing.push("identity");
  const valid=identity?checks.filter(c=>validCheck(c,identity,now)):[];
  for(const authority of ["RBQ","OPC"] as const){
    if(!valid.some(c=>c.authority===authority))missing.push(authority);
  }
  const keys=Object.keys(CLARA_WEIGHTS) as (keyof Dimensions)[];
  if(!dimensions||keys.some(k=>!Number.isFinite(dimensions[k])||dimensions[k]<1||dimensions[k]>5))missing.push("dimensions");
  // Historical decisions remain visible for independent review. Never infer a
  // current restriction or award an automatic compliance bonus from missing records.
  if(valid.some(c=>c.status==="active_restriction"||c.status==="historical_action"||c.status==="unresolved"||(c.authority==="RBQ"&&c.status==="not_applicable")))return {status:"review_required",score:null,missing};
  if(missing.length)return {status:"pending",score:null,missing};
  return {status:"eligible_for_score",score:Math.round(keys.reduce((sum,k)=>sum+dimensions![k]*CLARA_WEIGHTS[k],0)/10)/10,missing};
}
