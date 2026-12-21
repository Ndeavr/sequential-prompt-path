insert into public.booking_blackouts (contractor_id,start_at,end_at,reason,source)
select c.id, d::timestamp at time zone 'America/Toronto', (d+1)::timestamp at time zone 'America/Toronto','Congés des Fêtes','manual'
from public.contractors c cross join unnest(array[date '2026-12-24',date '2026-12-25',date '2026-12-31',date '2027-01-01']) as days(d)
where c.slug='la-boite-a-outils' and not exists (
select 1 from public.booking_blackouts b where b.contractor_id=c.id and b.start_at=(d::timestamp at time zone 'America/Toronto') and b.end_at=((d+1)::timestamp at time zone 'America/Toronto'));

create or replace function public.check_painting_holiday_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.booking_blackouts b join public.contractors c on c.id=b.contractor_id
    where c.slug='la-boite-a-outils' and b.contractor_id=new.contractor_id and new.scheduled_start<b.end_at and new.scheduled_end>b.start_at) then
    raise exception 'Créneau indisponible' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.check_painting_holiday_booking() from public;
create trigger check_painting_holiday_booking before insert or update of scheduled_start, scheduled_end, contractor_id on public.smart_bookings for each row execute function public.check_painting_holiday_booking();