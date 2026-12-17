import { describe, expect, it } from "vitest";
import { prepareRenoCall } from "../../supabase/functions/entrepreneur-contact/reno-call";
const input={contractor_id:"95751919-a337-4581-b361-cf01fc07e0af",property_id:"643c8929-539f-46c4-a8d2-ea737c0ef797",intent_id:"12345678-1234-4234-8234-123456789012"};
function fixture(opts:{auth?:boolean;name?:string;own?:boolean;eligible?:boolean;territory?:string;insertError?:string;collision?:boolean}={}){
 const reads:Array<[string,string,unknown]>=[],writes:Record<string,unknown>[]=[];
 const rows:Record<string,unknown>={profiles:{full_name:opts.name??"Fixture homeowner"},properties:opts.own===false?null:{id:input.property_id,address:"Synthetic address",city:"Laval"},contractors:opts.eligible===false?null:{id:input.contractor_id,phone:"+15145550100",city:"Montréal",service_areas:[opts.territory??"Laval"],specialty:"Peinture"},leads:opts.collision?null:{id:input.intent_id}};
 const client={auth:{getUser:async()=>({data:{user:opts.auth===false?null:{id:"authenticated-user"}},error:null})},from:(table:string)=>{
  const q={select:()=>q,eq:(key:string,value:unknown)=>{reads.push([table,key,value]);return q},maybeSingle:async()=>({data:rows[table],error:null}),insert:async(body:Record<string,unknown>)=>{writes.push(body);return {error:opts.insertError?{code:opts.insertError}:null}}};return q;
 }};
 return {client:client as unknown as Parameters<typeof prepareRenoCall>[0],writes,reads};
}
describe("authenticated Reno-Bulles call handoff",()=>{
 it("refuses anonymous, missing name, another owner's address, unverified or out-of-territory pro",async()=>{
  for(const options of [{auth:false},{name:""},{own:false},{eligible:false},{territory:"Québec"}]){
   const f=fixture(options);const res=await prepareRenoCall(f.client,"fixture-token",input);
   expect(res.status).not.toBe(200);expect(f.writes).toHaveLength(0);expect(res.body.phone).toBeUndefined();
  }
 });
 it("creates an owned, assigned manual CRM lead before returning a phone number",async()=>{
  const f=fixture();const res=await prepareRenoCall(f.client,"fixture-token",input);
  expect(res.body).toEqual({recorded:true,lead_id:input.intent_id,phone:"+15145550100"});
  expect(f.reads).toContainEqual(["properties","user_id","authenticated-user"]);
  expect(f.writes[0]).toMatchObject({id:input.intent_id,owner_profile_id:"authenticated-user",property_id:input.property_id,assigned_contractor_id:input.contractor_id,status:"new",matching_status:"manual",payload:{contact_status:"intent_only",follow_up_required:true,call_duration_seconds:null}});
 });
 it("fails closed when CRM fails, and accepts a duplicate only if it is the same owned request",async()=>{
  let f=fixture({insertError:"offline"});expect((await prepareRenoCall(f.client,"token",input)).body.phone).toBeUndefined();
  f=fixture({insertError:"23505",collision:true});expect((await prepareRenoCall(f.client,"token",input)).status).toBe(409);
  f=fixture({insertError:"23505"});expect((await prepareRenoCall(f.client,"token",input)).status).toBe(200);
  expect(f.reads).toContainEqual(["leads","owner_profile_id","authenticated-user"]);
 });
});
