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

-- Shared validation for reservation insertion and the separate read-only
-- revalidation experiment. SHA matching is only equality to a local fixture.
create function public.game9k_multilingual_catalog_check_experiment(p_key text,p_name text,p_expected_sha text) returns void
language plpgsql security definer set search_path='' as $$
declare expected_count integer; actual_sha text;
begin
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 select expected_category_count,source_sha into expected_count,actual_sha from public.game9k_multilingual_catalog_snapshot_experiment where id=true and state='ready' for share;
 if not found or (p_expected_sha is not null and actual_sha is distinct from p_expected_sha) or
    (select count(*) from public.game9k_multilingual_catalog_categories_experiment)<>expected_count or exists(
  select 1 from public.game9k_multilingual_catalog_categories_experiment c
  where (select count(*) from public.game9k_multilingual_catalog_labels_experiment l where l.category_key=c.category_key)<>12
 ) or exists(
  select 1 from public.game9k_multilingual_catalog_categories_experiment c,pg_catalog.unnest(c.aliases) a(alias)
  group by a.alias having pg_catalog.count(*)<>1
 ) or exists(
  select 1 from public.game9k_multilingual_catalog_categories_experiment a
  join public.game9k_multilingual_catalog_categories_experiment b on a.category_key<>b.category_key and a.slug=any(b.aliases)
 ) then raise exception 'Published catalog fixture unavailable'; end if;
 if exists(select 1 from public.game9k_multilingual_catalog_categories_experiment c where p_key=c.category_key or p_key=c.slug or p_key=any(c.aliases)) or exists(
  select 1 from public.game9k_multilingual_catalog_labels_experiment l
  where (pg_catalog.lower(pg_catalog.normalize(public.game9k_multilingual_trim(l.label),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C") =
        (pg_catalog.lower(pg_catalog.normalize(public.game9k_multilingual_trim(p_name),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C")
 ) then raise exception 'Published category collision'; end if;
end $$;
revoke all on function public.game9k_multilingual_catalog_check_experiment(text,text,text) from public,anon,authenticated;
create function public.game9k_multilingual_catalog_collision_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform public.game9k_multilingual_catalog_check_experiment(new.category_key,new.category_name,null);
 return new;
end $$;
revoke all on function public.game9k_multilingual_catalog_collision_experiment() from public,anon,authenticated;
create trigger game9k_multilingual_catalog_collision_experiment before insert or update on public.game9k_multilingual_reservations_experiment for each row execute function public.game9k_multilingual_catalog_collision_experiment();

-- Explicit service-role defaults are possible even after revoking PUBLIC.
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_multilingual_catalog_edit_experiment(),public.game9k_multilingual_catalog_check_experiment(text,text,text),public.game9k_multilingual_catalog_collision_experiment() from service_role;
end if; end $$;
