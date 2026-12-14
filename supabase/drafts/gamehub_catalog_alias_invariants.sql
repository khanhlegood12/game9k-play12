-- DISPOSABLE DATABASE EXPERIMENT ONLY. NOT A MIGRATION. Apply after
-- gamehub_profiles_reviews.sql. No client/service grants, sync job or operator
-- authentication. Reviewed aliases and cryptographic collision checks must be
-- established outside this SQL; the database sees hashes, not source URLs.
-- Privileged table owners can disable triggers or alter constraints. This is
-- not an authorization boundary for administrators or a production cutover.
begin;
create table public.game9k_hub_catalog_aliases_draft (
 source_key text primary key check(source_key ~ '^[a-f0-9]{64}$'),
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 unique(source_key,game_id)
);
-- Existing primary keys are the initial recorded aliases. This does not prove
-- their provenance or recover previously lost URLs.
insert into public.game9k_hub_catalog_aliases_draft(source_key,game_id)
 select source_key,id from public.game9k_hub_catalog_draft;
alter table public.game9k_hub_catalog_aliases_draft enable row level security;
revoke all on public.game9k_hub_catalog_aliases_draft from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_catalog_aliases_draft from service_role;
 end if;end$$;
-- A primary URL hash must always be an alias owned by the same game. Deferred
-- so a new game and its first alias can be added atomically in either order.
alter table public.game9k_hub_catalog_draft add constraint game9k_hub_primary_alias_draft_fk
 foreign key(source_key,id) references public.game9k_hub_catalog_aliases_draft(source_key,game_id)
 deferrable initially deferred;
create function public.game9k_hub_alias_immutable_draft() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Historical alias is immutable';end $$;
revoke all on function public.game9k_hub_alias_immutable_draft() from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_alias_immutable_draft() from service_role;
 end if;end$$;
create trigger game9k_hub_alias_no_change_draft before update or delete on public.game9k_hub_catalog_aliases_draft for each row execute function public.game9k_hub_alias_immutable_draft();
create trigger game9k_hub_alias_no_truncate_draft before truncate on public.game9k_hub_catalog_aliases_draft for each statement execute function public.game9k_hub_alias_immutable_draft();
commit;
