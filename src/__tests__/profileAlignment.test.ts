import {it,expect} from "vitest";
import {rankPreferences, nonProduction} from "../../supabase/functions/_shared/profileAlignment";
it("uses a shared preference without admitting excluded candidates or counting repeats",()=>{
 const mine=[{question_id:"priority",answer_code:"B",contractor_id:null}];
 const yes={...mine[0],contractor_id:"b"};
 const pool=["a","b"].map(id=>({id,score:80,reasons:[] as string[]}));
 const ranked=rankPreferences(pool,mine,[yes,yes,{...yes,contractor_id:"c"},{...yes,contractor_id:"a",answer_code:"A"}]);
 expect(ranked.map(x=>[x.id,x.score])).toEqual([["b",81],["a",80]]);
 expect(rankPreferences(pool,mine,[])).toEqual(pool);
 expect(rankPreferences(pool,[],[yes])).toEqual(pool);
});
it("identifies test and demo records",()=>{
 for(const x of [{is_test:true},{source:"qa"},{address:"[SANDBOX] 1"},{business_name:"Demo Pro"},{internal:true}])expect(nonProduction(x)).toBe(true);
 expect(nonProduction({source:"questionnaire"})).toBe(false);
});
