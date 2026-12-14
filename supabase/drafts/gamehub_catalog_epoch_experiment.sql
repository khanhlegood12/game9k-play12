-- DISPOSABLE DATABASE EXPERIMENT ONLY; NOT A MIGRATION. Apply after the base
-- and alias-invariant experiments. No client/service access, trusted catalog,
-- sync, authorization or deployment. This global lock has known deadlocks and
-- serializes ALL writes, even no-op statements. Do not deploy or expose.
begin;
create table public.game9k_hub_catalog_epoch_draft (
 singleton boolean primary key default true check(singleton),
 revision uuid not null default gen_random_uuid()
);
insert into public.game9k_hub_catalog_epoch_draft(singleton) values(true);
alter table public.game9k_hub_catalog_epoch_draft enable row level security;
revoke all on public.game9k_hub_catalog_epoch_draft from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_catalog_epoch_draft from service_role;
 end if;end$$;
-- Statement triggers acquire the epoch row before ordinary row mutations.
-- They rotate for zero affected rows too; rollback also rolls back rotation.
-- This is not proof that locks held by previous statements follow that order.
create function public.game9k_hub_bump_catalog_epoch_draft() returns trigger language plpgsql set search_path='' as $$
begin
 update public.game9k_hub_catalog_epoch_draft set revision=gen_random_uuid() where singleton;
 if not found then raise exception 'Catalog unavailable';end if;
 return null;
end $$;
create trigger game9k_hub_catalog_epoch_write_draft before insert or update or delete or truncate on public.game9k_hub_catalog_draft for each statement execute function public.game9k_hub_bump_catalog_epoch_draft();
create trigger game9k_hub_alias_epoch_write_draft before insert or update or delete or truncate on public.game9k_hub_catalog_aliases_draft for each statement execute function public.game9k_hub_bump_catalog_epoch_draft();
-- Test-only invoker function: expected version must come from the SAME
-- consistent snapshot as the state reviewed. No authorization or retry logic.
create function public.game9k_hub_test_primary_epoch_draft(p_game uuid,p_expected uuid,p_primary text,p_next text) returns uuid language plpgsql set search_path='' as $$
declare current_epoch uuid; next_epoch uuid;
begin
 if p_game is null or p_expected is null or p_primary is null or p_next is null or p_primary !~ '^[a-f0-9]{64}$' or p_next !~ '^[a-f0-9]{64}$' then raise exception 'Catalog unavailable';end if;
 select revision into current_epoch from public.game9k_hub_catalog_epoch_draft where singleton for update;
 if current_epoch is null or current_epoch<>p_expected then raise exception 'Catalog unavailable';end if;
 if not exists(select 1 from public.game9k_hub_catalog_aliases_draft where source_key=p_next and game_id=p_game) then raise exception 'Catalog unavailable';end if;
 update public.game9k_hub_catalog_draft set source_key=p_next where id=p_game and source_key=p_primary;
 if not found then raise exception 'Catalog unavailable';end if;
 select revision into next_epoch from public.game9k_hub_catalog_epoch_draft where singleton;
 return next_epoch;
end $$;
revoke all on function public.game9k_hub_bump_catalog_epoch_draft(),public.game9k_hub_test_primary_epoch_draft(uuid,uuid,text,text) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_bump_catalog_epoch_draft(),public.game9k_hub_test_primary_epoch_draft(uuid,uuid,text,text) from service_role;
 end if;end$$;
commit;
