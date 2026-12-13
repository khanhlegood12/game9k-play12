-- ISOLATED EXPERIMENT ONLY. Depends on studio_submission_details.sql.
-- Do not deploy or treat a stored SHA as proof of a GitHub snapshot. A trusted
-- importer, cross-system freshness fence, authorization and rollout do not exist.
-- This extension only models collision checks against a local fixture.
create table public.game9k_published_catalog_snapshot_draft (
 id boolean primary key check(id),
 source_sha text not null check(source_sha ~ '^[0-9a-f]{40}$'),
 expected_category_count integer not null check(expected_category_count between 1 and 10000),
 state text not null check(state in ('building','ready'))
);
create table public.game9k_published_categories_draft (
 category_key text primary key check(category_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 aliases text[] not null check(cardinality(aliases)>0 and array_position(aliases,null) is null and category_key=any(aliases))
);
create table public.game9k_published_category_labels_draft (
 category_key text not null references public.game9k_published_categories_draft(category_key) on delete cascade,
 language text not null check(language in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it')),
 label text not null check(char_length(public.game9k_trim_description_draft(label))>0),
 primary key(category_key,language)
);
alter table public.game9k_published_catalog_snapshot_draft enable row level security;
alter table public.game9k_published_categories_draft enable row level security;
alter table public.game9k_published_category_labels_draft enable row level security;
revoke all on public.game9k_published_catalog_snapshot_draft,public.game9k_published_categories_draft,public.game9k_published_category_labels_draft from public,anon,authenticated;

-- This serializes compliant local fixture rebuilds with reservation checks.
-- Privileged callers can still tamper with tables/triggers; production needs a
-- separately reviewed importer and operational fencing.
create function public.game9k_guard_catalog_fixture_edit_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.game9k_published_catalog_snapshot_draft where id=true and state='building' for update;
 if not found then raise exception 'Catalog fixture not building'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.game9k_guard_catalog_fixture_edit_draft() from public,anon,authenticated;
create trigger game9k_guard_catalog_fixture_categories_draft before insert or update or delete on public.game9k_published_categories_draft for each row execute function public.game9k_guard_catalog_fixture_edit_draft();
create trigger game9k_guard_catalog_fixture_labels_draft before insert or update or delete on public.game9k_published_category_labels_draft for each row execute function public.game9k_guard_catalog_fixture_edit_draft();

create function public.game9k_guard_published_category_draft() returns trigger
language plpgsql security definer set search_path='' as $$
declare expected_count integer;
begin
 -- This prototype relies on a fresh statement snapshot after a lock wait.
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- SHARE excludes a compliant transition to building while this check runs.
 select expected_category_count into expected_count from public.game9k_published_catalog_snapshot_draft where id=true and state='ready' for share;
 if not found or (select count(*) from public.game9k_published_categories_draft)<>expected_count or exists(
  select 1 from public.game9k_published_categories_draft c
  where (select count(*) from public.game9k_published_category_labels_draft l where l.category_key=c.category_key)<>12
 ) then raise exception 'Published catalog fixture unavailable'; end if;
 if exists(select 1 from public.game9k_published_categories_draft c where new.category_key=c.category_key or new.category_key=c.slug or new.category_key=any(c.aliases)) or exists(
  select 1 from public.game9k_published_category_labels_draft l
  where (pg_catalog.lower(pg_catalog.normalize(public.game9k_trim_description_draft(l.label),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C") =
        (pg_catalog.lower(pg_catalog.normalize(public.game9k_trim_description_draft(new.category_name),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C")
 ) then raise exception 'Published category collision'; end if;
 return new;
end $$;
revoke all on function public.game9k_guard_published_category_draft() from public,anon,authenticated;
create trigger game9k_guard_published_category_draft before insert or update on public.game9k_category_reservations_draft for each row execute function public.game9k_guard_published_category_draft();
