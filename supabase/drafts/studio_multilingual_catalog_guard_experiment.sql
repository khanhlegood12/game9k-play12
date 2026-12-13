-- ISOLATED EXPERIMENT ONLY. Depends on studio_multilingual_reservation_experiment.sql.
-- Do not deploy or treat a stored SHA as proof of a GitHub snapshot. A trusted
-- importer, cross-system freshness fence, authorization and rollout do not exist.
-- This extension only models collision checks against a local fixture.
create table public.game9k_multilingual_catalog_snapshot_experiment (
 id boolean primary key check(id),
 source_sha text not null check(source_sha ~ '^[0-9a-f]{40}$'),
 expected_category_count integer not null check(expected_category_count between 1 and 10000),
 state text not null check(state in ('building','ready'))
);
create table public.game9k_multilingual_catalog_categories_experiment (
 category_key text primary key check(category_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 aliases text[] not null check(cardinality(aliases)>0 and array_position(aliases,null) is null and category_key=any(aliases))
);
create table public.game9k_multilingual_catalog_labels_experiment (
 category_key text not null references public.game9k_multilingual_catalog_categories_experiment(category_key) on delete cascade,
 language text not null check(language in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it')),
 label text not null check(char_length(public.game9k_multilingual_trim(label))>0),
 primary key(category_key,language)
);
alter table public.game9k_multilingual_catalog_snapshot_experiment enable row level security;
alter table public.game9k_multilingual_catalog_categories_experiment enable row level security;
alter table public.game9k_multilingual_catalog_labels_experiment enable row level security;
revoke all on public.game9k_multilingual_catalog_snapshot_experiment,public.game9k_multilingual_catalog_categories_experiment,public.game9k_multilingual_catalog_labels_experiment from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on public.game9k_multilingual_catalog_snapshot_experiment,public.game9k_multilingual_catalog_categories_experiment,public.game9k_multilingual_catalog_labels_experiment from service_role; end if; end $$;

-- This serializes compliant local fixture rebuilds with reservation checks.
-- Privileged callers can still tamper with tables/triggers; production needs a
-- separately reviewed importer and operational fencing.
create function public.game9k_multilingual_catalog_edit_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.game9k_multilingual_catalog_snapshot_experiment where id=true and state='building' for update;
 if not found then raise exception 'Catalog fixture not building'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.game9k_multilingual_catalog_edit_experiment() from public,anon,authenticated;
create trigger game9k_multilingual_catalog_categories_edit_experiment before insert or update or delete on public.game9k_multilingual_catalog_categories_experiment for each row execute function public.game9k_multilingual_catalog_edit_experiment();
create trigger game9k_multilingual_catalog_labels_edit_experiment before insert or update or delete on public.game9k_multilingual_catalog_labels_experiment for each row execute function public.game9k_multilingual_catalog_edit_experiment();

create function public.game9k_multilingual_catalog_collision_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
declare expected_count integer;
begin
 -- This prototype relies on a fresh statement snapshot after a lock wait.
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- SHARE excludes a compliant transition to building while this check runs.
 select expected_category_count into expected_count from public.game9k_multilingual_catalog_snapshot_experiment where id=true and state='ready' for share;
 if not found or (select count(*) from public.game9k_multilingual_catalog_categories_experiment)<>expected_count or exists(
  select 1 from public.game9k_multilingual_catalog_categories_experiment c
  where (select count(*) from public.game9k_multilingual_catalog_labels_experiment l where l.category_key=c.category_key)<>12
  ) or exists(
  -- Each alias belongs to exactly one group; slugs may equal their own aliases
  -- but cannot ambiguously belong to another group.
  select 1 from public.game9k_multilingual_catalog_categories_experiment c,
    pg_catalog.unnest(c.aliases) a(alias)
  group by a.alias having pg_catalog.count(*)<>1
 ) or exists(
  select 1 from public.game9k_multilingual_catalog_categories_experiment a
  join public.game9k_multilingual_catalog_categories_experiment b on a.category_key<>b.category_key and a.slug=any(b.aliases)
 ) then raise exception 'Published catalog fixture unavailable'; end if;
 if exists(select 1 from public.game9k_multilingual_catalog_categories_experiment c where new.category_key=c.category_key or new.category_key=c.slug or new.category_key=any(c.aliases)) or exists(
  select 1 from public.game9k_multilingual_catalog_labels_experiment l
  where (pg_catalog.lower(pg_catalog.normalize(public.game9k_multilingual_trim(l.label),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C") =
        (pg_catalog.lower(pg_catalog.normalize(public.game9k_multilingual_trim(new.category_name),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C")
 ) then raise exception 'Published category collision'; end if;
 return new;
end $$;
revoke all on function public.game9k_multilingual_catalog_collision_experiment() from public,anon,authenticated;
create trigger game9k_multilingual_catalog_collision_experiment before insert or update on public.game9k_multilingual_reservations_experiment for each row execute function public.game9k_multilingual_catalog_collision_experiment();
