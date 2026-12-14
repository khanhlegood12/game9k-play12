-- DISPOSABLE DATABASE EXPERIMENT ONLY. NOT A MIGRATION. Apply after the base,
-- alias and epoch drafts. No client/service grants, auth, pagination, provenance
-- or production use. All rows and the epoch are read in ONE SQL statement.
begin;
create function public.game9k_hub_test_catalog_snapshot_draft(p_game_limit integer,p_alias_limit integer) returns jsonb
language plpgsql stable set search_path='' as $$
declare n_games bigint; n_aliases bigint; n_invalid bigint; n_epoch bigint; epoch uuid; payload jsonb;
begin
 if p_game_limit is null or p_game_limit<1 or p_game_limit>10000 or p_alias_limit is null or p_alias_limit<1 or p_alias_limit>50000 then raise exception 'Catalog snapshot unavailable';end if;
 -- Bounded inputs: the extra row detects overflow, never a partial snapshot.
 -- Inactive rows are included; active state itself is intentionally omitted.
 with games as materialized (
  select id,source_key from public.game9k_hub_catalog_draft order by id limit (p_game_limit+1)
 ), aliases as materialized (
  select game_id,source_key from public.game9k_hub_catalog_aliases_draft order by source_key limit (p_alias_limit+1)
 ), grouped as (
  select game_id,jsonb_agg(source_key order by source_key) as keys,count(*) as n
  from aliases group by game_id
 ), checks as (
  select (select count(*) from games) as games_count,(select count(*) from aliases) as aliases_count,
   (select count(*) from games g left join grouped a on a.game_id=g.id where a.n is null or a.n>11 or not (a.keys ? g.source_key))
     +(select count(*) from aliases a left join games g on g.id=a.game_id where g.id is null) as invalid_count,
   (select count(*) from public.game9k_hub_catalog_epoch_draft where singleton) as epoch_count,
   (select revision from public.game9k_hub_catalog_epoch_draft where singleton) as epoch_value
 ), assembled as (
  select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'primaryKey',g.source_key,'aliasKeys',a.keys) order by g.id),'[]'::jsonb) as rows
  from games g left join grouped a on a.game_id=g.id
 )
 select checks.games_count,checks.aliases_count,checks.invalid_count,checks.epoch_count,checks.epoch_value,assembled.rows
 into n_games,n_aliases,n_invalid,n_epoch,epoch,payload from checks cross join assembled;
 if n_games>p_game_limit or n_aliases>p_alias_limit or n_invalid<>0 or n_epoch<>1 or epoch is null then raise exception 'Catalog snapshot unavailable';end if;
 return jsonb_build_object('revision',epoch,'rows',payload);
end $$;
revoke all on function public.game9k_hub_test_catalog_snapshot_draft(integer,integer) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_test_catalog_snapshot_draft(integer,integer) from service_role;
 end if;end$$;
commit;
