-- DISPOSABLE EXPERIMENT ONLY; NOT A MIGRATION OR RELEASE DESIGN.
-- Apply after gamehub_profiles_reviews.sql, gamehub_review_pagination_experiment.sql,
-- and gamehub_moderation_experiment.sql. No client/service permissions.
-- This addresses only same-account/same-game delete/recreate in this isolated
-- schema. It introduces lock-order deadlocks, data retention and operations
-- questions. A delete that commits before hide can still evade a failed hide.
-- Do not deploy. Privileged owners can bypass triggers/constraints.
begin;
create table public.game9k_hub_moderation_holds_draft (
 user_id uuid not null references auth.users(id) on delete cascade,
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 held boolean not null default false,
 primary key(user_id,game_id)
);
alter table public.game9k_hub_moderation_holds_draft enable row level security;
revoke all on public.game9k_hub_moderation_holds_draft from public,anon,authenticated;
-- Existing hidden rows start held; review deletion never deletes this row.
insert into public.game9k_hub_moderation_holds_draft(user_id,game_id,held)
 select user_id,game_id,moderation_state='hidden' from public.game9k_hub_reviews_draft;
create function public.game9k_hub_hold_guard_draft() returns trigger language plpgsql security definer set search_path='' as $$
declare is_held boolean;
begin
 if tg_op='UPDATE' and (new.user_id is distinct from old.user_id or new.game_id is distinct from old.game_id) then raise exception 'Review identity immutable';end if;
 -- This lock follows the review row lock on UPDATE but precedes it in the
 -- moderator function. PostgreSQL can abort one transaction with 40P01.
 insert into public.game9k_hub_moderation_holds_draft(user_id,game_id) values(new.user_id,new.game_id) on conflict do nothing;
 select held into is_held from public.game9k_hub_moderation_holds_draft where user_id=new.user_id and game_id=new.game_id for update;
 if not found then raise exception 'Hold unavailable';end if;
 if is_held then new.moderation_state:='hidden';end if;
 return new;
end $$;
revoke all on function public.game9k_hub_hold_guard_draft() from public,anon,authenticated;
create trigger game9k_hub_hold_guard_draft before insert or update on public.game9k_hub_reviews_draft for each row execute function public.game9k_hub_hold_guard_draft();
-- Permissions and moderator verification are still experimental. A stale
-- review or moderator revision rolls back the hold update too.
create or replace function public.game9k_hub_moderate_review_draft(p_expected_user uuid,p_page_key uuid,p_review_revision uuid,p_moderation_revision uuid,p_state text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();target_user uuid;target_game uuid;next_revision uuid;
begin
 if uid is null or uid is distinct from p_expected_user or p_page_key is null or p_review_revision is null or p_moderation_revision is null
  or p_state is null or p_state not in ('visible','hidden') then raise exception 'Moderation unavailable';end if;
 perform 1 from public.game9k_hub_moderators_draft where user_id=uid for share;
 if not found then raise exception 'Moderation unavailable';end if;
 -- Hint only; review key and revisions are rechecked by the final UPDATE.
 select user_id,game_id into target_user,target_game from public.game9k_hub_reviews_draft where page_key=p_page_key and user_id<>uid;
 if target_user is null then raise exception 'Moderation unavailable';end if;
 insert into public.game9k_hub_moderation_holds_draft(user_id,game_id) values(target_user,target_game) on conflict do nothing;
 update public.game9k_hub_moderation_holds_draft set held=(p_state='hidden') where user_id=target_user and game_id=target_game;
 if not found then raise exception 'Moderation unavailable';end if;
 update public.game9k_hub_reviews_draft set moderation_state=p_state,moderation_revision=gen_random_uuid()
 where user_id=target_user and game_id=target_game and page_key=p_page_key and revision=p_review_revision and moderation_revision=p_moderation_revision and moderation_state<>p_state
 returning moderation_revision into next_revision;
 if next_revision is null then raise exception 'Moderation unavailable';end if;
 return next_revision;
end $$;
revoke all on function public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_moderation_holds_draft from service_role;
 revoke all on function public.game9k_hub_hold_guard_draft(),public.game9k_hub_moderate_review_draft(uuid,uuid,uuid,uuid,text) from service_role;
 end if;end$$;
commit;
