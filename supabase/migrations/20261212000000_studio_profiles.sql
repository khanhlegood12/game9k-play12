-- Additive studio profiles. Existing game submissions and PRs remain unchanged.
-- Apply only after review and checking the target database migration history.
create table public.game9k_studio_profiles (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 100),
 description text not null default '' check (char_length(description)<=1000),
 website text check (website is null or (char_length(website)<=2048 and website ~ '^https://[^[:space:]@]+$' and position(chr(92) in website)=0 and website !~ '[[:cntrl:]]')),
 status text not null default 'draft' check (status in ('draft','pending','approved','rejected','suspended')),
 revision uuid not null default gen_random_uuid(),
 reason text check (reason is null or char_length(btrim(reason)) between 1 and 1000),
 submitted_at timestamptz, reviewed_at timestamptz, reviewed_by uuid references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check ((status='draft' and reason is null and reviewed_at is null and reviewed_by is null) or
        (status='pending' and reason is null and submitted_at is not null and reviewed_at is null and reviewed_by is null) or
        (status='approved' and reason is null and submitted_at is not null and reviewed_at is not null and reviewed_by is not null) or
        (status in ('rejected','suspended') and reason is not null and submitted_at is not null and reviewed_at is not null and reviewed_by is not null))
);
create unique index game9k_studio_profiles_name_idx on public.game9k_studio_profiles(lower(btrim(name)));
alter table public.game9k_studio_profiles enable row level security;
revoke all on public.game9k_studio_profiles from public,anon,authenticated;
grant select on public.game9k_studio_profiles to authenticated;
create policy studio_profile_owner_admin on public.game9k_studio_profiles for select to authenticated using (user_id=auth.uid() or public.game9k_is_admin());

create table public.game9k_studio_profile_history (
 id bigint generated always as identity primary key,
 profile_id uuid not null references public.game9k_studio_profiles(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null check (action in ('created','updated','submitted','approved','rejected','suspended','restored')),
 reason text, created_at timestamptz not null default now()
);
create index game9k_studio_profile_history_idx on public.game9k_studio_profile_history(profile_id,created_at desc,id desc);
alter table public.game9k_studio_profile_history enable row level security;
revoke all on public.game9k_studio_profile_history from public,anon,authenticated;
grant select on public.game9k_studio_profile_history to authenticated;
create policy studio_profile_history_owner_admin on public.game9k_studio_profile_history for select to authenticated using (
 exists(select 1 from public.game9k_studio_profiles p where p.id=profile_id and (p.user_id=auth.uid() or public.game9k_is_admin()))
);

-- Expected user and revision fence stale actions and account switches. No client
-- can set approval fields directly. An edit of approved content requires review.
create function public.game9k_save_studio_profile(p_expected_user_id uuid,p_revision uuid,p_name text,p_description text,p_website text)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.game9k_studio_profiles%rowtype; result uuid; site text:=nullif(btrim(coalesce(p_website,'')), '');
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id then raise exception 'Not authorized'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 100 or p_description is null or char_length(p_description)>1000 then raise exception 'Invalid profile'; end if;
 if site is not null and (char_length(site)>2048 or site !~ '^https://[^[:space:]@]+$' or position(chr(92) in site)>0 or site ~ '[[:cntrl:]]') then raise exception 'Invalid website'; end if;
 select * into p from public.game9k_studio_profiles where user_id=auth.uid() for update;
 if not found then
  if p_revision is not null then raise exception 'Profile changed'; end if;
  insert into public.game9k_studio_profiles(user_id,name,description,website) values(auth.uid(),btrim(p_name),p_description,site) returning id into result;
  insert into public.game9k_studio_profile_history(profile_id,actor_id,action) values(result,auth.uid(),'created');
 else
  if p_revision is null or p.revision<>p_revision or p.status='suspended' then raise exception 'Profile changed'; end if;
  update public.game9k_studio_profiles set name=btrim(p_name),description=p_description,website=site,
   status=case when p.status='approved' then 'pending' else p.status end,
   submitted_at=case when p.status='approved' then now() else p.submitted_at end,
   reviewed_at=case when p.status='approved' then null else p.reviewed_at end,
   reviewed_by=case when p.status='approved' then null else p.reviewed_by end,
   revision=gen_random_uuid(),updated_at=now() where id=p.id;
  result:=p.id;
  insert into public.game9k_studio_profile_history(profile_id,actor_id,action) values(result,auth.uid(),'updated');
 end if;
 return result;
end $$;
revoke all on function public.game9k_save_studio_profile(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.game9k_save_studio_profile(uuid,uuid,text,text,text) to authenticated;

create function public.game9k_submit_studio_profile(p_expected_user_id uuid,p_revision uuid) returns void language plpgsql security definer set search_path='' as $$
declare id uuid;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id or p_revision is null then raise exception 'Not authorized'; end if;
 update public.game9k_studio_profiles set status='pending',reason=null,submitted_at=now(),reviewed_at=null,reviewed_by=null,revision=gen_random_uuid(),updated_at=now()
 where user_id=auth.uid() and revision=p_revision and status in ('draft','rejected') returning game9k_studio_profiles.id into id;
 if id is null then raise exception 'Profile changed'; end if;
 insert into public.game9k_studio_profile_history(profile_id,actor_id,action) values(id,auth.uid(),'submitted');
end $$;
revoke all on function public.game9k_submit_studio_profile(uuid,uuid) from public,anon;
grant execute on function public.game9k_submit_studio_profile(uuid,uuid) to authenticated;

create function public.game9k_review_studio_profile(p_profile_id uuid,p_expected_admin_id uuid,p_revision uuid,p_decision text,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare result uuid; reason_text text:=nullif(btrim(coalesce(p_reason,'')),'');
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_admin_id or not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 if p_revision is null or p_decision is null or p_decision not in ('approve','reject','suspend','restore') or (p_decision in ('reject','suspend') and (reason_text is null or char_length(reason_text)>1000)) or (p_decision in ('approve','restore') and reason_text is not null) then raise exception 'Invalid decision'; end if;
 update public.game9k_studio_profiles set status=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' when 'restore' then 'pending' else 'suspended' end,
  reason=case when p_decision in ('approve','restore') then null else reason_text end,submitted_at=case when p_decision='restore' then now() else submitted_at end,reviewed_at=case when p_decision='restore' then null else now() end,reviewed_by=case when p_decision='restore' then null else auth.uid() end,revision=gen_random_uuid(),updated_at=now()
 where id=p_profile_id and revision=p_revision and ((p_decision in ('approve','reject') and status='pending') or (p_decision='suspend' and status='approved') or (p_decision='restore' and status='suspended')) returning game9k_studio_profiles.id into result;
 if result is null then raise exception 'Profile changed'; end if;
 insert into public.game9k_studio_profile_history(profile_id,actor_id,action,reason) values(result,auth.uid(),case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' when 'restore' then 'restored' else 'suspended' end,case when p_decision in ('approve','restore') then null else reason_text end);
end $$;
revoke all on function public.game9k_review_studio_profile(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.game9k_review_studio_profile(uuid,uuid,uuid,text,text) to authenticated;

-- Only approved public fields; no account IDs, reasons or audit information.
create function public.game9k_public_studio_directory(p_offset integer default 0) returns table(id uuid,name text,description text,website text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Invalid page'; end if;
 return query select s.id,s.name,s.description,s.website from public.game9k_studio_profiles s where s.status='approved' order by lower(s.name),s.id limit 8 offset p_offset;
end $$;
revoke all on function public.game9k_public_studio_directory(integer) from public;
grant execute on function public.game9k_public_studio_directory(integer) to anon,authenticated;
