-- DISPOSABLE EXPERIMENT ONLY. Not a migration or production API. Apply only
-- after gamehub_profiles_reviews.sql to an isolated database. No client grants.
-- UUID keyset ordering is arbitrary, not chronological; pages do not form a
-- snapshot. The cursor is public and linkable: see the storage experiment.
begin;
alter table public.game9k_hub_reviews_draft add column page_key uuid not null default gen_random_uuid();
alter table public.game9k_hub_reviews_draft add constraint game9k_hub_review_page_key_draft_unique unique(page_key);
create index game9k_hub_review_page_draft_idx on public.game9k_hub_reviews_draft(game_id,page_key);
create function public.game9k_hub_review_page_key_immutable_draft() returns trigger language plpgsql set search_path='' as $$
begin
 if new.page_key is distinct from old.page_key then raise exception 'Review page key immutable';end if;
 return new;
end $$;
revoke all on function public.game9k_hub_review_page_key_immutable_draft() from public,anon,authenticated;
create trigger game9k_hub_review_page_key_immutable_draft before update on public.game9k_hub_reviews_draft for each row execute function public.game9k_hub_review_page_key_immutable_draft();
-- Cursor binds to a game only by caller convention, not authentication. An
-- inactive or unknown game returns the same empty page. No total count.
create function public.game9k_hub_public_review_page_draft(p_game uuid,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_game is null then raise exception 'Reviews unavailable';end if;
 select jsonb_build_object(
  'reviews',coalesce(jsonb_agg(jsonb_build_object(
    'name',x.display_name,'username',case when x.is_public then x.username else null end,
    'rating',x.rating,'content',x.content,'date',x.review_day) order by x.page_key)
    filter(where x.position<=20),'[]'::jsonb),
  'next_after',case when coalesce(bool_or(x.position>20),false)
    then (max(x.page_key::text) filter(where x.position=20)) else null end)
 into result from (
  select p.display_name,p.username,p.is_public,r.rating,r.content,r.page_key,
   (r.created_at at time zone 'UTC')::date::text review_day,
   row_number() over(order by r.page_key) position
  from public.game9k_hub_reviews_draft r
  join public.game9k_hub_profiles_draft p on p.user_id=r.user_id
  join public.game9k_hub_catalog_draft g on g.id=r.game_id and g.active
  where r.game_id=p_game and (p_after is null or r.page_key>p_after)
  order by r.page_key limit 21
 ) x;
 return result;
end $$;
revoke all on function public.game9k_hub_public_review_page_draft(uuid,uuid) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_public_review_page_draft(uuid,uuid),public.game9k_hub_review_page_key_immutable_draft() from service_role;
 end if;end$$;
commit;
