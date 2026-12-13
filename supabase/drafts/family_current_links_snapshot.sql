-- EXPERIMENTAL ONLY: apply after family_progress.sql to a disposable database.
-- Not a migration. No operation receipt, identity verification, delivery-time
-- revocation, pagination or production readiness is provided by this function.
-- A returned row is a point-in-time observation, never proof that a particular
-- invitation created a link (a link can predate or outlive that attempt).
-- These experimental indexes support each participant-side ordered top-N scan.
-- Building them can lock/write heavily on an existing table; not a migration.
create index game9k_links_parent_snapshot_draft_idx on public.game9k_family_links(parent_id,id);
create index game9k_links_player_snapshot_draft_idx on public.game9k_family_links(player_id,id);
create function public.game9k_current_family_links_snapshot_draft(
 p_expected_user_id uuid, p_progress_epoch uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb; uid uuid := auth.uid();
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null then
  raise exception 'Links unavailable';
 end if;
 -- Authorization, counterpart joins and serialization all run within ONE SQL
 -- statement snapshot. Splitting the epoch check from the read could expose a
 -- re-enabled account's data to a request captured under an old consent epoch.
 select jsonb_build_object('links', observed.links, 'truncated', observed.truncated)
 into result
 from public.game9k_progress_profiles me
 cross join lateral (
  select coalesce(jsonb_agg(jsonb_build_object('role', q.role, 'nickname', q.nickname)
           order by q.id) filter (where q.position <= 20),'[]'::jsonb) links,
         coalesce(bool_or(q.position > 20),false) truncated
  from (
   select l.id, p.nickname,
     case when l.parent_id=uid then 'player'::text else 'parent'::text end role,
     row_number() over (order by l.id) position
   from (
    (select id,parent_id,player_id from public.game9k_family_links
     where parent_id=uid order by id limit 21)
    union all
    (select id,parent_id,player_id from public.game9k_family_links
     where player_id=uid order by id limit 21)
   ) l
   join public.game9k_progress_profiles p
     on p.user_id=case when l.parent_id=uid then l.player_id else l.parent_id end
   order by l.id limit 21
  ) q
 ) observed
 where me.user_id=uid and me.progress_epoch=p_progress_epoch;
 if not found then raise exception 'Links unavailable'; end if;
 return result;
end $$;
revoke all on function public.game9k_current_family_links_snapshot_draft(uuid,uuid) from public, anon, authenticated;
grant execute on function public.game9k_current_family_links_snapshot_draft(uuid,uuid) to authenticated;
