-- DISPOSABLE EXPERIMENT ONLY; not a migration. Depends on
-- gamehub_profiles_reviews.sql. No production grants, cache or UI wiring.
-- A page is a point-in-time read, not a stable snapshot across requests.
-- UUID ordering is arbitrary; cursor is the last public game ID, not a user ID.
-- Never interpret a null result as evidence that an account exists.
begin;
-- Public random epoch is not the auth user ID. Rename/privacy changes rotate
-- it so a continuation cannot silently switch to a different profile. This
-- does not make multiple pages a snapshot or revoke already-read responses.
alter table public.game9k_hub_profiles_draft add column public_games_epoch uuid not null default gen_random_uuid() unique;
create function public.game9k_hub_rotate_games_epoch_draft() returns trigger language plpgsql set search_path='' as $$
begin
 if new.username is distinct from old.username or new.is_public is distinct from old.is_public then
  new.public_games_epoch:=gen_random_uuid();
 end if;
 return new;
end $$;
revoke all on function public.game9k_hub_rotate_games_epoch_draft() from public,anon,authenticated;
create trigger game9k_hub_rotate_games_epoch_draft before update on public.game9k_hub_profiles_draft for each row execute function public.game9k_hub_rotate_games_epoch_draft();
create function public.game9k_hub_public_games_draft(p_username text,p_status text,p_after uuid,p_epoch uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_username is null or p_username !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' or p_username='settings'
  or (p_status is not null and p_status not in ('played','playing','planned','dropped'))
  or (p_after is not null and p_epoch is null) then
  raise exception 'Games unavailable';
 end if;
 -- The profile lookup and page share the statement snapshot. Both private and
 -- absent profiles return SQL null; game identities only for active games.
 select jsonb_build_object('epoch',p.public_games_epoch,'games',coalesce(
   (select jsonb_agg(jsonb_build_object('game_id',q.game_id,'status',q.status) order by q.game_id)
      filter(where q.position<=20) from (
       select s.game_id,s.status,row_number() over(order by s.game_id) position
       from public.game9k_hub_status_draft s
       join public.game9k_hub_catalog_draft g on g.id=s.game_id and g.active
       where s.user_id=p.user_id and (p_status is null or s.status=p_status)
        and (p_after is null or s.game_id>p_after)
       order by s.game_id limit 21
      ) q),'[]'::jsonb),
   'has_more',coalesce((select count(*)>20 from (
       select 1 from public.game9k_hub_status_draft s
       join public.game9k_hub_catalog_draft g on g.id=s.game_id and g.active
       where s.user_id=p.user_id and (p_status is null or s.status=p_status)
        and (p_after is null or s.game_id>p_after)
       order by s.game_id limit 21
      ) q),false)) into result
 from public.game9k_hub_profiles_draft p where p.username=p_username and p.is_public and (p_epoch is null or p.public_games_epoch=p_epoch);
 return result;
end $$;
revoke all on function public.game9k_hub_public_games_draft(text,text,uuid,uuid) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_public_games_draft(text,text,uuid,uuid),public.game9k_hub_rotate_games_epoch_draft() from service_role;
 end if;end$$;
commit;
