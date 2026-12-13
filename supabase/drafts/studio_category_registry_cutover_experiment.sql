-- DISPOSABLE TEST DATABASE ONLY. This is NOT a migration or deployment plan.
-- Removing the legacy category CHECK allows EVERY authenticated old/new writer
-- to submit any key a privileged actor adds to the registry; there is no safe
-- catalog synchronization, GitHub lock, controlled writer or rollback here.
-- Do not run against Supabase, grant registry writes, or activate the feature.
-- Strict metadata checks are exploratory, not a complete security preflight.
do $$
declare expected text[]:=array['puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'];
 role_name text; category_attribute smallint; registry_attribute smallint; actual_check text;
begin
 -- The locks last through the containing transaction; DDL can block writers.
 lock table public.game9k_submissions,public.game9k_category_registry in access exclusive mode;
 select attnum into category_attribute from pg_catalog.pg_attribute where attrelid='public.game9k_submissions'::regclass and attname='categoria' and attnotnull and not attisdropped;
 select attnum into registry_attribute from pg_catalog.pg_attribute where attrelid='public.game9k_category_registry'::regclass and attname='category_key' and attnotnull and not attisdropped;
 if category_attribute is null or registry_attribute is null then raise exception 'Category cutover prerequisites unavailable'; end if;
 if not exists(select 1 from pg_catalog.pg_class where oid='public.game9k_category_registry'::regclass and relrowsecurity) then raise exception 'Category cutover prerequisites unavailable'; end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if pg_catalog.to_regrole(role_name) is not null and (
   pg_catalog.has_table_privilege(role_name,'public.game9k_category_registry','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or
   pg_catalog.has_any_column_privilege(role_name,'public.game9k_category_registry','SELECT,INSERT,UPDATE,REFERENCES')
  ) then raise exception 'Category cutover prerequisites unavailable'; end if;
 end loop;
 if (select count(*) from public.game9k_category_registry)<>16 or exists(select 1 from public.game9k_category_registry where not(category_key=any(expected))) then raise exception 'Category cutover prerequisites unavailable'; end if;
 if not exists(select 1 from pg_catalog.pg_constraint where conrelid='public.game9k_submissions'::regclass and conname='game9k_submissions_category_registry_fkey' and contype='f' and convalidated and not condeferrable and confrelid='public.game9k_category_registry'::regclass and conkey=array[category_attribute]::smallint[] and confkey=array[registry_attribute]::smallint[] and confupdtype='r' and confdeltype='r') then raise exception 'Category cutover prerequisites unavailable'; end if;
 select pg_catalog.pg_get_constraintdef(oid) into actual_check from pg_catalog.pg_constraint where conrelid='public.game9k_submissions'::regclass and conname='game9k_submissions_categoria_check' and contype='c' and convalidated and conkey=array[category_attribute]::smallint[];
 -- Intentionally exact and conservative: any expression/version drift stops.
 if actual_check is distinct from $check$CHECK ((categoria = ANY (ARRAY['puzzle'::text, 'shooter'::text, 'arcade'::text, 'match-3'::text, 'memory'::text, 'trivia'::text, 'girls'::text, 'sports'::text, 'soccer'::text, 'racing'::text, 'card'::text, 'solitaire'::text, 'adventure'::text, 'platformer'::text, '2048'::text, 'stickman'::text])))$check$ then raise exception 'Category cutover prerequisites unavailable'; end if;
 alter table public.game9k_submissions drop constraint game9k_submissions_categoria_check;
end $$;
