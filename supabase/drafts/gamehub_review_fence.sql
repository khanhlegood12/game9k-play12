-- ISOLATED EXPERIMENT ONLY; apply after gamehub_profiles_reviews.sql in a
-- disposable database. Not a migration. All client grants remain revoked.
-- Never mix these fenced mutations with the unfenced review functions: a
-- writer bypassing the slot breaks its ordering guarantees. This experiment
-- does not provide idempotent receipts, moderation, retention or rate limits.
create table public.game9k_hub_review_slots_draft (
 user_id uuid not null references public.game9k_hub_profiles_draft(user_id) on delete cascade,
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 intent_version uuid not null default gen_random_uuid(),
 primary key(user_id,game_id)
);
alter table public.game9k_hub_review_slots_draft enable row level security;
revoke all on public.game9k_hub_review_slots_draft from public,anon,authenticated;
-- Explicit preparation is a WRITE: it invalidates earlier preparations in all
-- tabs for this account and game. A later read can observe committed state after
-- this transaction, but cannot prove who/what caused it or prevent newer writes.
create function public.game9k_hub_prepare_review_draft(p_expected_user uuid,p_game uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_game is null then raise exception 'Review unavailable';end if;
 -- Common lock order: profile -> catalog -> slot -> review.
 perform 1 from public.game9k_hub_profiles_draft where user_id=uid for share;if not found then raise exception 'Review unavailable';end if;
 -- Inactive games remain preparable so a user can remove an old review.
 perform 1 from public.game9k_hub_catalog_draft where id=p_game for share;if not found then raise exception 'Review unavailable';end if;
 insert into public.game9k_hub_review_slots_draft(user_id,game_id) values(uid,p_game)
 on conflict(user_id,game_id) do update set intent_version=gen_random_uuid() returning intent_version into token;
 return token;
end $$;
create function public.game9k_hub_fenced_save_review_draft(
 p_expected_user uuid,p_game uuid,p_profile_revision uuid,p_intent uuid,p_expected_revision uuid,p_rating integer,p_content text,p_confirm_public boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();next_revision uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_game is null or p_profile_revision is null or p_intent is null
   or p_rating is null or p_rating not between 1 and 5 or p_content is null or char_length(p_content)>2000 or p_confirm_public is distinct from true then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_profiles_draft where user_id=uid and revision=p_profile_revision for share;if not found then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=p_game and active for share;if not found then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_review_slots_draft where user_id=uid and game_id=p_game and intent_version=p_intent for update;if not found then raise exception 'Review unavailable';end if;
 if p_expected_revision is null then
  insert into public.game9k_hub_reviews_draft(user_id,game_id,rating,content) values(uid,p_game,p_rating,p_content) on conflict do nothing returning revision into next_revision;
 else
  update public.game9k_hub_reviews_draft set rating=p_rating,content=p_content,updated_at=clock_timestamp(),revision=gen_random_uuid()
   where user_id=uid and game_id=p_game and revision=p_expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'Review unavailable';end if;
 update public.game9k_hub_review_slots_draft set intent_version=gen_random_uuid() where user_id=uid and game_id=p_game;
 return next_revision;
end $$;
create function public.game9k_hub_fenced_delete_review_draft(
 p_expected_user uuid,p_game uuid,p_profile_revision uuid,p_intent uuid,p_expected_revision uuid
) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or uid is distinct from p_expected_user or p_game is null or p_profile_revision is null or p_intent is null or p_expected_revision is null then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_profiles_draft where user_id=uid and revision=p_profile_revision for share;if not found then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=p_game for share;if not found then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_review_slots_draft where user_id=uid and game_id=p_game and intent_version=p_intent for update;if not found then raise exception 'Review unavailable';end if;
 delete from public.game9k_hub_reviews_draft where user_id=uid and game_id=p_game and revision=p_expected_revision;
 if not found then raise exception 'Review unavailable';end if;
 update public.game9k_hub_review_slots_draft set intent_version=gen_random_uuid() where user_id=uid and game_id=p_game;
 return true;
end $$;
revoke all on function public.game9k_hub_prepare_review_draft(uuid,uuid),public.game9k_hub_fenced_save_review_draft(uuid,uuid,uuid,uuid,uuid,integer,text,boolean),public.game9k_hub_fenced_delete_review_draft(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_review_slots_draft from service_role;
 revoke all on function public.game9k_hub_prepare_review_draft(uuid,uuid),public.game9k_hub_fenced_save_review_draft(uuid,uuid,uuid,uuid,uuid,integer,text,boolean),public.game9k_hub_fenced_delete_review_draft(uuid,uuid,uuid,uuid,uuid) from service_role;
 end if;end$$;
