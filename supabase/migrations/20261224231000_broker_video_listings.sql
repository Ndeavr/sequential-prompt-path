-- One preauthorized five-second generation per credit. No credits granted by default.
create table public.broker_video_credits (
 owner_id uuid primary key references auth.users on delete cascade,
 remaining integer not null default 0 check (remaining >= 0)
);
create table public.broker_video_listings (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 title text not null check(char_length(title) between 1 and 120),
 city text not null check(char_length(city) between 1 and 80),
 price integer not null check(price > 0),
 photo text not null, listing text not null,
 job text unique, video text, published boolean not null default false,
 created_at timestamptz not null default now(),
 check(not published or video is not null)
);
alter table public.broker_video_listings enable row level security;
alter table public.broker_video_credits enable row level security;
revoke all on public.broker_video_listings,public.broker_video_credits from public,anon,authenticated;
grant all on public.broker_video_listings,public.broker_video_credits to service_role;
create function public.reserve_listing_video(p_owner uuid,p_id uuid) returns boolean
language plpgsql set search_path = public as $$
begin
 update broker_video_credits set remaining=remaining-1 where owner_id=p_owner and remaining>0;
 if not found then return false; end if;
 update broker_video_listings set job='reserved-'||p_id where id=p_id and owner_id=p_owner and job is null;
 if not found then raise exception 'Already reserved'; end if;
 return true;
end $$;
revoke all on function public.reserve_listing_video(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_listing_video(uuid,uuid) to service_role;
insert into storage.buckets(id,name,public,allowed_mime_types,file_size_limit)
 values('broker-clips','broker-clips',false,array['video/mp4'],26214400);
