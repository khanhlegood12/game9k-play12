-- DISPOSABLE EXPERIMENT ONLY; not a migration, authorization design, policy,
-- moderation system or public API. Apply only after base + review pagination.
-- No grants are given, not even service_role. All privileged use in tests is
-- on an isolated database. Existing in-flight reads can still return old data.
-- KNOWN BYPASS: an author can delete a hidden review and recreate it visible;
-- do not use this as moderation enforcement. No audit, case queue or appeal.
begin;
alter table public.game9k_hub_reviews_draft add column moderation_state text not null default 'visible' check(moderation_state in ('visible','hidden')),
 add column moderation_revision uuid not null default gen_random_uuid();
create table public.game9k_hub_moderators_draft (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.game9k_hub_reports_draft (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references auth.users(id) on delete cascade,
 review_user uuid not null,
 game_id uuid not null,
 review_revision uuid not null,
 reason text not null check(reason in ('harassment','sexual','violence','spam','other')),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(review_user,game_id) references public.game9k_hub_reviews_draft(user_id,game_id) on delete cascade,
 unique(reporter,review_user,game_id,review_revision)
);
alter table public.game9k_hub_moderators_draft enable row level security;
alter table public.game9k_hub_reports_draft enable row level security;
revoke all on public.game9k_hub_moderators_draft,public.game9k_hub_reports_draft from public,anon,authenticated;
-- A review key/revision pair is needed, but no existing public read provides
-- both. This protocol is intentionally not wired to public report UI.
-- No free-form report text is accepted or stored.
create function public.game9k_hub_report_review_draft(p_expected_user uuid,p_page_key uuid,p_review_revision uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();target public.game9k_hub_reviews_draft%rowtype;target_game uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_page_key is null or p_review_revision is null
  or p_reason is null or p_reason not in ('harassment','sexual','violence','spam','other') then raise exception 'Report unavailable';end if;
 -- Resolve an untrusted hint, then lock catalog before the review, matching
 -- the base writer's catalog-before-review order. Recheck everything under
 -- lock; the first lookup never authorizes the report.
 select r.game_id into target_game from public.game9k_hub_reviews_draft r where r.page_key=p_page_key;
 if target_game is null then raise exception 'Report unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=target_game and active for share;
 if not found then raise exception 'Report unavailable';end if;
 select r.* into target from public.game9k_hub_reviews_draft r
 where r.page_key=p_page_key and r.game_id=target_game and r.revision=p_review_revision and r.moderation_state='visible'
 for update;
 if not found or target.user_id=uid then raise exception 'Report unavailable';end if;
 insert into public.game9k_hub_reports_draft(reporter,review_user,game_id,review_revision,reason)
 values(uid,target.user_id,target.game_id,target.revision,p_reason) on conflict do nothing;
 if not found then raise exception 'Report unavailable';end if;
 return true;
end $$;
-- The moderator set is test-only. Actual identity/role provisioning, stronger
-- authentication, separation of duties and auditing are not implemented.
create function public.game9k_hub_moderate_review_draft(p_expected_user uuid,p_page_key uuid,p_review_revision uuid,p_moderation_revision uuid,p_state text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();next_revision uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_page_key is null or p_review_revision is null or p_moderation_revision is null
  or p_state is null or p_state not in ('visible','hidden') then raise exception 'Moderation unavailable';end if;
 -- Serialize with moderator revocation; this still cannot revoke a response
 -- already delivered or constrain a privileged database owner.
 perform 1 from public.game9k_hub_moderators_draft where user_id=uid for share;
 if not found then raise exception 'Moderation unavailable';end if;
 update public.game9k_hub_reviews_draft set moderation_state=p_state,moderation_revision=gen_random_uuid()
 where user_id<>uid and page_key=p_page_key and revision=p_review_revision and moderation_revision=p_moderation_revision and moderation_state<>p_state
 returning moderation_revision into next_revision;
 if next_revision is null then raise exception 'Moderation unavailable';end if;
 return next_revision;
end $$;
-- Replace BOTH known public paths in this experimental bundle. Any other
-- existing or future path, cached response or in-flight snapshot may leak a
-- hidden review. No grants are added; CREATE OR REPLACE preserves old grants.
create or replace function public.game9k_hub_public_reviews_draft(p_game uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('reviews',coalesce(jsonb_agg(jsonb_build_object('name',x.display_name,'username',case when x.is_public then x.username else null end,'rating',x.rating,'content',x.content,'date',x.review_day) order by x.created_at desc,x.user_id) filter(where x.position<=20),'[]'::jsonb),'has_more',coalesce(bool_or(x.position>20),false))
 from (
  select p.display_name,p.username,p.is_public,r.rating,r.content,r.created_at,r.user_id,(r.created_at at time zone 'UTC')::date::text review_day,
   row_number() over(order by r.created_at desc,r.user_id) position
  from public.game9k_hub_reviews_draft r join public.game9k_hub_profiles_draft p on p.user_id=r.user_id
  join public.game9k_hub_catalog_draft g on g.id=r.game_id and g.active
  where r.game_id=p_game and r.moderation_state='visible' order by r.created_at desc,r.user_id limit 21
 ) x
$$;
create or replace function public.game9k_hub_public_review_page_draft(p_game uuid,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_game is null then raise exception 'Reviews unavailable';end if;
 select jsonb_build_object('reviews',coalesce(jsonb_agg(jsonb_build_object(
  'name',x.display_name,'username',case when x.is_public then x.username else null end,
  'rating',x.rating,'content',x.content,'date',x.review_day) order by x.page_key)
  filter(where x.position<=20),'[]'::jsonb),
  'next_after',case when coalesce(bool_or(x.position>20),false) then (max(x.page_key::text) filter(where x.position=20)) else null end)
 into result from (
  select p.display_name,p.username,p.is_public,r.rating,r.content,r.page_key,
   (r.created_at at time zone 'UTC')::date::text review_day,row_number() over(order by r.page_key) position
  from public.game9k_hub_reviews_draft r join public.game9k_hub_profiles_draft p on p.user_id=r.user_id
  join public.game9k_hub_catalog_draft g on g.id=r.game_id and g.active
  where r.game_id=p_game and r.moderation_state='visible' and (p_after is null or r.page_key>p_after)
  order by r.page_key limit 21
 ) x;
 return result;
end $$;
revoke all on function public.game9k_hub_report_review_draft(uuid,uuid,uuid,text),public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text),public.game9k_hub_public_reviews_draft(uuid),public.game9k_hub_public_review_page_draft(uuid,uuid) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_moderators_draft,public.game9k_hub_reports_draft from service_role;
 revoke all on function public.game9k_hub_report_review_draft(uuid,uuid,uuid,text),public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text),public.game9k_hub_public_reviews_draft(uuid),public.game9k_hub_public_review_page_draft(uuid,uuid) from service_role;
 end if;end$$;
commit;
