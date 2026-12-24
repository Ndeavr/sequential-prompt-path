-- Deploy route function with this migration, then set VITE_BOOKING_WINDOWS=enabled and rebuild. Keep existing schedules.
begin;
create table public.booking_overrides(
 id uuid primary key default gen_random_uuid(),
 contractor_id uuid not null references public.contractors(id) on delete cascade,
 starts_on date not null, ends_on date not null,
 kind text not null check(kind in ('distance','fourth')),
 minutes int,
 check(ends_on between starts_on and starts_on+365),
 check(case when kind='fourth' then minutes is not null and minutes between 1 and 60
       else minutes is null or minutes between 1 and 240 end)
);
alter table public.booking_overrides enable row level security;
revoke all on public.booking_overrides from public,anon,authenticated;
grant select,insert,delete on public.booking_overrides to authenticated;
grant select on public.booking_overrides to service_role;
create policy manage_windows on public.booking_overrides for all to authenticated
 using(public.owns_contractor(contractor_id) or public.has_role(auth.uid(),'admin'))
 with check(public.owns_contractor(contractor_id) or public.has_role(auth.uid(),'admin'));
create index on public.booking_overrides(contractor_id,ends_on);
-- Only opaque busy ranges and days requiring a route check leave the server.
create function public.booking_exception_windows(p_contractor_id uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('busy',coalesce((select jsonb_agg(jsonb_build_object('start_at',start_at,'end_at',end_at))
 from public.booking_blackouts where contractor_id=p_contractor_id and end_at>now() and start_at<now()+interval '1 year'),'[]'),
 'route',coalesce((select jsonb_agg(jsonb_build_object('from',starts_on,'to',ends_on,'extra',kind='fourth'))
 from public.booking_overrides where contractor_id=p_contractor_id and ends_on>=(now() at time zone 'America/Toronto')::date),'[]'))
$$;
revoke all on function public.booking_exception_windows(uuid) from public;
grant execute on function public.booking_exception_windows(uuid) to anon,authenticated;
create table public.booking_route_checks(
 id uuid primary key, contractor_id uuid not null, type_id uuid not null,
 slot timestamptz not null, owner_id uuid not null, address_key text not null,
 held int not null, checked_at timestamptz not null default clock_timestamp(),
 rule_ids uuid[] not null, schedule_key text not null
);
alter table public.booking_route_checks enable row level security;
revoke all on public.booking_route_checks from public,anon,authenticated;
grant all on public.booking_route_checks to service_role;
create function public.guard_booking_windows() returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
declare
 d date:=(new.scheduled_start at time zone 'America/Toronto')::date;
 total int; cap int; extra boolean; ids uuid[]; snapshot text;
begin
 if new.status not in ('pending','pending_payment','confirmed','en_route') then return new; end if;
 if tg_op='UPDATE' and old.status in ('pending','pending_payment','confirmed','en_route') and
 (new.contractor_id,new.appointment_type_id,new.scheduled_start,new.scheduled_end,new.address_line1,new.city)
 is not distinct from (old.contractor_id,old.appointment_type_id,old.scheduled_start,old.scheduled_end,old.address_line1,old.city) then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.contractor_id::text,42));
 if exists(select from public.booking_blackouts where contractor_id=new.contractor_id
 and start_at<new.scheduled_end and end_at>new.scheduled_start) then raise exception 'booking_blocked'; end if;
 select array_agg(id order by id),bool_or(kind='fourth') into ids,extra from public.booking_overrides
 where contractor_id=new.contractor_id and d between starts_on and ends_on;
 if ids is null then return new; end if;
 select max_daily_count into cap from public.booking_appointment_types where id=new.appointment_type_id
 and contractor_id=new.contractor_id and is_active and new.scheduled_end=new.scheduled_start+duration_minutes*interval '1 minute';
 if cap is null then raise exception 'invalid_type'; end if;
 select count(*),coalesce(string_agg(id::text,',' order by id),'') into total,snapshot from public.smart_bookings
 where contractor_id=new.contractor_id and id<>new.id and status in ('pending','pending_payment','confirmed','en_route')
 and (scheduled_start at time zone 'America/Toronto')::date=d;
 if total>=(case when extra then least(4,case when cap=3 then 4 else cap end) else cap end) then raise exception 'daily_limit'; end if;
 if total>0 then
 delete from public.booking_route_checks where id=new.id and owner_id=auth.uid() and contractor_id=new.contractor_id
 and type_id=new.appointment_type_id and slot=new.scheduled_start and checked_at>clock_timestamp()-interval '90 seconds'
 and rule_ids=ids and schedule_key=snapshot and booking_route_checks.held=total
 and address_key=encode(sha256(convert_to(new.address_line1||chr(10)||new.city,'UTF8')),'hex');
 if not found then raise exception 'route_check_required'; end if;
 end if;
 return new;
end $$;
create trigger booking_windows before insert or update on public.smart_bookings
 for each row execute function public.guard_booking_windows();
commit;
