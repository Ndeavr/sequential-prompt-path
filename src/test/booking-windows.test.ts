// @vitest-environment node
import {it,expect} from "vitest";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {rank,windowRule,type Override} from "../../supabase/functions/booking-route-options/rank";
const date="2027-01-12", start=Date.parse(date+"T21:00:00Z");
const dist:Override={id:"a",starts_on:date,ends_on:date,kind:"distance",minutes:null};
const fourth:Override={...dist,id:"b",kind:"fourth",minutes:15};
it.each([[60,5],[90,4]])("visit %i minutes checks distance, expiry, fourth and fifth",async(duration,cap)=>{
 const route=(minutes:number|null,rows:Override[],n:number)=>rank([start],[{start:start-7200000,end:start-3600000,place:"origin"}],duration,0,0,0,30,"destination",async()=>minutes,d=>windowRule(rows,d,n,cap,30));
 expect(await route(45,[dist],1)).toEqual([start]);
 expect(await route(61,[dist],1)).toEqual([]);
 expect(windowRule([dist],"2027-01-13",1,cap,30).limit).toBe(30);
 expect(await route(15,[fourth],3)).toEqual([start]);
 for(const minutes of [null,16]) expect(await route(minutes,[dist,fourth],3)).toEqual([]);
 expect(await route(1,[fourth],4)).toEqual([]);
});
it("Toronto vacation, forged proof, and two competing fourth visits",async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
 create function owns_contractor(uuid) returns boolean language sql as $$select true$$;
 create function has_role(uuid,text) returns boolean language sql as $$select false$$;
 create table contractors(id uuid primary key default auth.uid());insert into contractors default values;
 create table booking_blackouts(contractor_id uuid default auth.uid(),start_at timestamptz,end_at timestamptz);
 create table booking_appointment_types(id uuid default auth.uid(),contractor_id uuid default auth.uid(),max_daily_count int default 3,is_active boolean default true,duration_minutes int default 60);
 insert into booking_appointment_types default values;
 create table smart_bookings(id uuid primary key default gen_random_uuid(),appointment_type_id uuid default auth.uid(),contractor_id uuid default auth.uid(),scheduled_start timestamptz,scheduled_end timestamptz,status text default 'pending',address_line1 text default 'x',city text default 'y');`);
 await db.exec(readFileSync("supabase/staged/booking-windows/activate.sql","utf8"));
 await db.exec(`insert into booking_blackouts(start_at,end_at) values('2027-01-04 05:00Z','2027-01-11 05:00Z');`);
 await expect(db.exec("insert into smart_bookings(scheduled_start,scheduled_end) values('2027-01-11 03:00Z','2027-01-11 04:00Z')")).rejects.toThrow(/booking_blocked/);
 await db.exec(`insert into smart_bookings(scheduled_start,scheduled_end) select t,t+interval '1h' from generate_series('2027-01-12 13:00Z'::timestamptz,'2027-01-12 17:00Z','2 hours')t;
 insert into booking_overrides(contractor_id,starts_on,ends_on,kind,minutes)values(auth.uid(),'2027-01-12','2027-01-12','fourth',15);`);
 const book=(i:number)=>db.exec(`insert into smart_bookings(id,scheduled_start,scheduled_end) values('00000000-0000-4000-8000-00000000000${i}','2027-01-12 21:00Z','2027-01-12 22:00Z')`);
 await expect(book(2)).rejects.toThrow(/route_check_required/);
 for(const i of [2,3])await db.exec(`insert into booking_route_checks(id,contractor_id,type_id,slot,owner_id,address_key,held,rule_ids,schedule_key)select '00000000-0000-4000-8000-00000000000${i}',auth.uid(),auth.uid(),'2027-01-12 21:00Z',auth.uid(),encode(sha256(convert_to('x'||chr(10)||'y','UTF8')),'hex'),3,array(select id from booking_overrides),string_agg(id::text,',' order by id) from smart_bookings`);
 const results=await Promise.allSettled([book(2),book(3)]);
 expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
 }finally{await db.close()}
},30000);
