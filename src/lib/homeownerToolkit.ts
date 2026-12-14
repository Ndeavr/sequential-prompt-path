/** Pure, local homeowner calculations. No external requests or personal data. */
export const money = (n: number) => new Intl.NumberFormat("fr-CA",{style:"currency",currency:"CAD"}).format(n);
export function numberInput(s: string): number | null {
  if (!s.trim()) return null;
  const n = Number(s.trim().replace(",","."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function mortgage(principal: number, rate: number, years: number): number | null {
  if (![principal,rate,years].every(Number.isFinite) || principal < 0 || rate < 0 || rate > 100 || years <= 0 || years > 100) return null;
  const n = years * 12;
  if (rate === 0) return principal / n;
  const r = Math.expm1(Math.log1p(rate / 200) / 6);
  return principal * r / -Math.expm1(-n * Math.log1p(r));
}
export function ownership(price: number, down: number, rate: number, years: number, annualTaxes: number, monthlyOther: number): number | null {
  if (![price,down,annualTaxes,monthlyOther].every(Number.isFinite) || price < 0 || down < 0 || down > price || annualTaxes < 0 || monthlyOther < 0) return null;
  const p = mortgage(price-down,rate,years);
  return p === null ? null : p + annualTaxes/12 + monthlyOther;
}
export type Bracket = { cap: number | null; percent: number };
export function transferDuty(base: number, brackets: Bracket[]): number | null {
  if (!Number.isFinite(base) || base < 0 || !brackets.length || brackets[brackets.length - 1]?.cap !== null) return null;
  let previous = 0, result = 0;
  for (let i=0;i<brackets.length;i++){
    const b=brackets[i];
    if (!Number.isFinite(b.percent)||b.percent<0||b.percent>100) return null;
    if (b.cap===null && i!==brackets.length-1) return null;
    if (b.cap!==null && (!Number.isFinite(b.cap)||b.cap<=previous)) return null;
    const cap=b.cap??Infinity;
    result+=Math.max(0, Math.min(base,cap)-previous)*b.percent/100;
    previous=cap;
  }
  return result;
}
export function annualTaxDifference(current:number, proposed:number, perHundred:number): number|null {
  if (![current,proposed,perHundred].every(n=>Number.isFinite(n)&&n>=0)) return null;
  return (current-proposed)*perHundred/100;
}
export function estimate(quantity:number, unitLow:number, unitHigh:number, fixed:number, contingency:number): [number,number]|null {
  if (![quantity,unitLow,unitHigh,fixed,contingency].every(n=>Number.isFinite(n)&&n>=0)||unitHigh<unitLow||contingency>100) return null;
  return [(quantity*unitLow+fixed)*(1+contingency/100),(quantity*unitHigh+fixed)*(1+contingency/100)];
}
export function listingUrl(raw:string): string|null {
  try {
    const u=new URL(raw.trim());
    if(u.protocol!=="https:"||u.username||u.password||u.port) return null;
    return ["centris.ca","realtor.ca","duproprio.com"].some(h=>u.hostname===h||u.hostname.endsWith("."+h)) ? u.href : null;
  } catch { return null; }
}
export const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const existingTools=[
  ["Vérifier un entrepreneur","Licence RBQ, identité, documents","/verifier-un-entrepreneur","Vérifier"],
  ["Comparer mes soumissions","Importer jusqu’à trois soumissions déjà reçues","/analyse-soumissions/importer","Vérifier"],
  ["Studio de design IA","Cuisine, salle de bain, peinture, aménagement","/design","Concevoir"],
  ["Visualiser mes rénovations","Concepts visuels, avant/après","/alex/renovation","Concevoir"],
  ["Calculateur peinture","Surfaces, quantités et coût","/peinture/calculateur","Estimer"],
  ["Estimation IA","Questions de budget et de travaux","/estimations-ai","Estimer"],
  ["Subventions","Explorer les aides à la rénovation","/calculateur-subventions","Finances"],
  ["Diagnostic photo","Analyse préliminaire d’un problème","/diagnostic-photo","Protéger"],
  ["Passeport maison","Dossier et historique de la propriété","/proprietaires/passeport-maison","Protéger"],
  ["Score maison","Indicateurs de l’état de la propriété","/score-maison","Protéger"],
  ["Entretien préventif","Planifier les interventions","/entretien-preventif","Protéger"],
  ["Parler à Clara","Poser une question ou trouver un professionnel","/conversation","Accompagnement"]
] as const;
