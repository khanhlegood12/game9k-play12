-- DISPOSABLE EXPERIMENT ONLY. NOT A MIGRATION / PRODUCTION MODERATION.
-- Apply after profiles_reviews, review_fence, review_pagination,
-- moderation and moderation_hold experiments, in an isolated database.
-- Cooperative writers only; uncoupled writers, the older moderation RPC and
-- account cascades may deadlock. No production grants, identity provisioning,
-- audit or evidence. Existing in-flight statements and custom-role privileges
-- are not removed by revoking grants.
begin;
create table public.game9k_hub_moderation_cases_draft (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references auth.users(id) on delete cascade,
 author uuid not null references auth.users(id) on delete cascade,
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 review_revision uuid not null,
 reason text not null check(reason in ('harassment','sexual','violence','spam','other')),
 state text not null default 'open' check(state in ('open','held')),
 revision uuid not null default gen_random_uuid(),
 unique(reporter,author,game_id,review_revision)
);
alter table public.game9k_hub_moderation_cases_draft enable row level security;
revoke all on public.game9k_hub_moderation_cases_draft from public,anon,authenticated;
-- Captures no text: this is not sufficient evidence of an alleged violation.
-- It can survive review deletion, but not deletion of either account.
create function public.game9k_hub_open_review_case_draft(p_expected_user uuid,p_page_key uuid,p_review_revision uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();target_user uuid;target_game uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_page_key is null or p_review_revision is null
  or p_reason is null or p_reason not in ('harassment','sexual','violence','spam','other') then raise exception 'Case unavailable';end if;
 select r.user_id,r.game_id into target_user,target_game from public.game9k_hub_reviews_draft r where r.page_key=p_page_key;
 if target_user is null or target_user=uid then raise exception 'Case unavailable';end if;
 -- The slot order is only effective if every writer honors it.
 perform 1 from public.game9k_hub_profiles_draft where user_id=target_user for share;if not found then raise exception 'Case unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=target_game and active for share;if not found then raise exception 'Case unavailable';end if;
 insert into public.game9k_hub_review_slots_draft(user_id,game_id) values(target_user,target_game) on conflict do nothing;
 perform 1 from public.game9k_hub_review_slots_draft where user_id=target_user and game_id=target_game for update;
 perform 1 from public.game9k_hub_reviews_draft where user_id=target_user and game_id=target_game and page_key=p_page_key and revision=p_review_revision and moderation_state='visible' for update;
 if not found then raise exception 'Case unavailable';end if;
 insert into public.game9k_hub_moderation_cases_draft(reporter,author,game_id,review_revision,reason)
 values(uid,target_user,target_game,p_review_revision,p_reason) on conflict do nothing;
 if not found then raise exception 'Case unavailable';end if;
 return true;
end $$;
-- A decision can be made after review deletion because the case survives.
-- It applies to the author/game, not just the reported text; without evidence,
-- appeals and policy controls this may suppress a different innocent review.
create function public.game9k_hub_hold_from_case_draft(p_expected_user uuid,p_case uuid,p_revision uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();target_user uuid;target_game uuid;next_revision uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_case is null or p_revision is null then raise exception 'Case unavailable';end if;
 perform 1 from public.game9k_hub_moderators_draft where user_id=uid for share;if not found then raise exception 'Case unavailable';end if;
 select author,game_id into target_user,target_game from public.game9k_hub_moderation_cases_draft where id=p_case and state='open' and revision=p_revision;
 if target_user is null or target_user=uid then raise exception 'Case unavailable';end if;
 perform 1 from public.game9k_hub_profiles_draft where user_id=target_user for share;if not found then raise exception 'Case unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=target_game for share;if not found then raise exception 'Case unavailable';end if;
 insert into public.game9k_hub_review_slots_draft(user_id,game_id) values(target_user,target_game) on conflict do nothing;
 perform 1 from public.game9k_hub_review_slots_draft where user_id=target_user and game_id=target_game for update;
 -- Gate then review is safe only relative to writers that have the slot.
 insert into public.game9k_hub_moderation_holds_draft(user_id,game_id) values(target_user,target_game) on conflict do nothing;
 update public.game9k_hub_moderation_holds_draft set held=true where user_id=target_user and game_id=target_game;
 update public.game9k_hub_reviews_draft set moderation_state='hidden',moderation_revision=gen_random_uuid() where user_id=target_user and game_id=target_game and moderation_state<>'hidden';
 update public.game9k_hub_moderation_cases_draft set state='held',revision=gen_random_uuid() where id=p_case and state='open' and revision=p_revision returning revision into next_revision;
 if next_revision is null then raise exception 'Case unavailable';end if;
 return next_revision;
end $$;
revoke all on function public.game9k_hub_open_review_case_draft(uuid,uuid,uuid,text),public.game9k_hub_hold_from_case_draft(uuid,uuid,uuid),public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_moderation_cases_draft from service_role;
 revoke all on function public.game9k_hub_open_review_case_draft(uuid,uuid,uuid,text),public.game9k_hub_hold_from_case_draft(uuid,uuid,uuid),public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text) from service_role;
 end if;end$$;
commit;
