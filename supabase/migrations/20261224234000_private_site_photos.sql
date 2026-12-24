-- Media is never added to contractor_media or the public portfolio.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('site-photos','site-photos',false,10485760,array['image/jpeg']);

create table public.site_photos (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id),
  property_id uuid not null references public.properties(id),
  contractor_id uuid not null references public.contractors(id),
  uploader uuid not null,
  recipient uuid not null,
  source text not null check (source in ('device','companycam')),
  created_at timestamptz not null default now(),
  shared_at timestamptz
);
create index site_photos_job on public.site_photos(appointment_id,uploader);
create index site_photos_passport on public.site_photos(property_id,recipient) where shared_at is not null;
alter table public.site_photos enable row level security;
revoke all on public.site_photos from public,anon,authenticated;

create function public.site_photo_access(object_path text, writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from public.site_photos s
   join public.properties p on p.id=s.property_id
   join public.contractors c on c.id=s.contractor_id
   where object_path=s.id::text||'.jpg' and (
     (s.uploader=auth.uid() and c.user_id=auth.uid()
       and (not writing or (s.shared_at is null and s.created_at>now()-interval '15 minutes')))
     or (not writing and s.shared_at is not null and s.recipient=auth.uid()
         and coalesce(p.claimed_by,p.user_id)=auth.uid())
   )
 )
$$;
revoke all on function public.site_photo_access(text,boolean) from public,anon;
grant execute on function public.site_photo_access(text,boolean) to authenticated;
create policy site_photo_read on storage.objects for select to authenticated
 using (bucket_id='site-photos' and public.site_photo_access(name,false));
create policy site_photo_insert on storage.objects for insert to authenticated
 with check (bucket_id='site-photos' and public.site_photo_access(name,true));

create policy site_anon_guard on storage.objects as restrictive for all to anon
 using (bucket_id<>'site-photos') with check (bucket_id<>'site-photos');
-- Guard against unrelated permissive storage policies.
create policy site_read_guard on storage.objects as restrictive for select to authenticated
 using (bucket_id<>'site-photos' or (auth.uid() is not null and public.site_photo_access(name,false)));
create policy site_insert_guard on storage.objects as restrictive for insert to authenticated
 with check (bucket_id<>'site-photos' or (auth.uid() is not null and public.site_photo_access(name,true)));
create policy site_update_guard on storage.objects as restrictive for update to public
 using (bucket_id<>'site-photos') with check (bucket_id<>'site-photos');
create policy site_delete_guard on storage.objects as restrictive for delete to public
 using (bucket_id<>'site-photos');

create function public.jobsite_photos(
 operation text, job uuid default null, home uuid default null,
 selection uuid[] default null, origin text default 'device'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 target record;
 new_id uuid;
 affected integer;
begin
 if actor is null then raise exception 'Unauthorized'; end if;
 if operation='passport' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'date',s.shared_at,'label',c.business_name) order by s.shared_at desc)
    from public.site_photos s join public.properties p on p.id=s.property_id
    join public.contractors c on c.id=s.contractor_id
    where s.property_id=home and s.shared_at is not null and s.recipient=actor
      and coalesce(p.claimed_by,p.user_id)=actor),'[]'::jsonb);
 end if;
 if operation='jobs' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'label',
     concat_ws(' · ',coalesce(p.full_address,p.address),p.city,a.project_category,
       to_char(coalesce(a.scheduled_at,a.created_at) at time zone 'America/Toronto','YYYY-MM-DD HH24:MI'))) order by a.created_at desc)
    from public.appointments a join public.contractors c on c.id=a.contractor_id
    join public.properties p on p.id=a.property_id
    where c.user_id=actor and a.status in ('confirmed','completed')
     and a.homeowner_user_id=coalesce(p.claimed_by,p.user_id)),'[]'::jsonb);
 end if;
 select a.property_id,a.contractor_id,a.homeowner_user_id into target
 from public.appointments a join public.contractors c on c.id=a.contractor_id
 join public.properties p on p.id=a.property_id
 where a.id=job and c.user_id=actor and a.status in ('confirmed','completed')
   and a.homeowner_user_id=coalesce(p.claimed_by,p.user_id) for share of a,c,p;
 if not found then raise exception 'Invalid job'; end if;
 if operation='reserve' then
   insert into public.site_photos(appointment_id,property_id,contractor_id,uploader,recipient,source)
   values(job,target.property_id,target.contractor_id,actor,target.homeowner_user_id,origin)
   returning id into new_id;
   return to_jsonb(new_id);
 elsif operation='list' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'date',s.created_at,
     'shared',s.shared_at is not null,'label',s.source) order by s.created_at desc)
     from public.site_photos s join storage.objects o on o.bucket_id='site-photos' and o.name=s.id::text||'.jpg'
     where s.appointment_id=job and s.uploader=actor and s.property_id=target.property_id
       and s.recipient=target.homeowner_user_id and s.contractor_id=target.contractor_id),'[]'::jsonb);
 elsif operation='share' and cardinality(selection) between 1 and 30 then
   update public.site_photos s set shared_at=now()
   where s.id=any(selection) and s.appointment_id=job and s.uploader=actor
     and s.property_id=target.property_id and s.contractor_id=target.contractor_id
     and s.recipient=target.homeowner_user_id and s.shared_at is null
     and exists(select 1 from storage.objects o where o.bucket_id='site-photos' and o.name=s.id::text||'.jpg');
   get diagnostics affected = row_count;
   if affected<>cardinality(selection) then raise exception 'Invalid selection'; end if;
   insert into public.notifications(profile_id,type,title,body,channel,entity_type,entity_id,metadata)
   select pr.id,'site_photos_shared','Photos de chantier',
     'Votre entrepreneur a ajouté des photos à votre Passeport Maison.',
     'in_app','property',target.property_id,jsonb_build_object('path','/dashboard/properties/'||target.property_id||'/passport')
   from public.profiles pr where pr.user_id=target.homeowner_user_id limit 1;
   return to_jsonb(affected);
 end if;
 raise exception 'Invalid action';
end $$;
revoke all on function public.jobsite_photos(text,uuid,uuid,uuid[],text) from public,anon;
grant execute on function public.jobsite_photos(text,uuid,uuid,uuid[],text) to authenticated;
