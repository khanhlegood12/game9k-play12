-- DISPOSABLE DATABASE EXPERIMENT ONLY. NOT A MIGRATION OR RELEASE PROCEDURE.
-- Deferred triggers test a narrow cross-table invariant at transaction end:
-- submissions using a nonlegacy category need a metadata row, and metadata
-- must remain while the parent exists. This checks existence only, not
-- provenance, approval, catalog publication or safety.
-- Owners/superusers can disable or drop triggers or TRUNCATE tables; do not
-- infer that this protects against malicious privileged writers.
create function public.studio_new_category_metadata_invariant_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; current_category text;
 legacy_keys constant text[]:=array['puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'];
begin
 if tg_table_name='game9k_submissions' then
  target:=new.id;
  -- An INSERT of an old category cannot require an existing metadata row.
  -- Any later category UPDATE queues its own independent constraint check.
  if tg_op='INSERT' and new.categoria=any(legacy_keys) then return null; end if;
 else target:=old.submission_id;
 end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Serialize with concurrent category changes/deletion. The subsequent SELECT
 -- gets a fresh READ COMMITTED snapshot after any lock wait.
 select categoria into current_category from public.game9k_submissions where id=target for update;
 if not found then return null; end if;
 if tg_table_name='game9k_submission_multilingual' and not exists(select 1 from public.game9k_submission_multilingual where submission_id=target) then
  raise exception 'Multilingual metadata removal unavailable';
 end if;
 if not(current_category=any(legacy_keys))
  and not exists(select 1 from public.game9k_submission_multilingual where submission_id=target) then
  raise exception 'New category requires multilingual metadata';
 end if;
 return null;
end $$;
revoke all on function public.studio_new_category_metadata_invariant_experiment() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.studio_new_category_metadata_invariant_experiment() from service_role; end if;
end $$;
create constraint trigger studio_new_category_metadata_submission_experiment
 after insert or update of categoria on public.game9k_submissions
 deferrable initially deferred for each row execute function public.studio_new_category_metadata_invariant_experiment();
create constraint trigger studio_new_category_metadata_deletion_experiment
 after delete or update of submission_id on public.game9k_submission_multilingual
 deferrable initially deferred for each row execute function public.studio_new_category_metadata_invariant_experiment();
