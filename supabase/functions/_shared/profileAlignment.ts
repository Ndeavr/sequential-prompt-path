type Answer = { contractor_id: string | null; question_id: string; answer_code: string };
type Candidate = { id:string; score:number; reasons:string[] };

// Only rank already eligible contractors. Missing answers have no effect.
// A single shared preference is worth one point. The total is capped at five.
export function rankPreferences<T extends Candidate>(eligible:T[], homeowner:Answer[], professionals:Answer[]):T[] {
  const mine = new Map(homeowner.map(a=>[a.question_id,a.answer_code]));
  const byCompany = new Map<string,Map<string,string>>();
  for(const row of professionals){
    if(!row.contractor_id || !mine.has(row.question_id)) continue;
    const replies = byCompany.get(row.contractor_id) ?? new Map<string,string>();
    replies.set(row.question_id,row.answer_code);
    byCompany.set(row.contractor_id,replies);
  }
  return eligible.map(candidate=>{
    const replies = byCompany.get(candidate.id);
    if(!replies?.size)return candidate;
    let same=0;
    for(const [id,value] of replies)if(mine.get(id)===value)same++;
    if(!same)return candidate;
    const bonus=Math.round(Math.min(5,replies.size)*same/replies.size);
    if(!bonus)return candidate;
    return {...candidate,score:Math.min(100,candidate.score+bonus),
      reasons:[...candidate.reasons,'Préférences de collaboration compatibles']};
  }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}

export function nonProduction(value:unknown):boolean {
  if(!value || typeof value!=='object')return false;
  return Object.entries(value).some(([key,v])=>
    /^(is_?)?(test|demo|sandbox|internal|simulation|synthetic|founder|qa|e2e)$/i.test(key) && [true,1,'1','true'].includes(v) ||
    /^(source|mode|environment|origin|business_name|address|full_name|email)$/i.test(key) && typeof v==='string' &&
    /(?:^|[^a-z])(test[s]?|d[eé]mo|sandbox|internal|interne|simulation|synthetic|founder|qa|e2e)(?:[^a-z]|$)|@(?:unpro\.ca|example\.(?:org|net|com)|[^@]+\.invalid)$/i.test(v));
}
