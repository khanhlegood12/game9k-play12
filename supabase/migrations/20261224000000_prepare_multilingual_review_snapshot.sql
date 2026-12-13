-- Disabled read preparation only. No client or service role may execute it.
-- A returned snapshot is not a claim, publication authority, or a lock after
-- this transaction ends. Review and publication must independently recheck.
create function public.game9k_prepare_multilingual_review_snapshot(p_expected_admin uuid,p_submission uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_submission is null then raise exception 'Review snapshot unavailable'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Serialize this read with revocation, matching the review writer's lock.
 perform 1 from public.game9k_admins where user_id=auth.uid() for share;
 if not found then raise exception 'Review snapshot unavailable'; end if;
 -- One statement gives a coherent snapshot of submission and metadata. Only
 -- pending multilingual rows are returned; absent and ineligible are alike.
 select pg_catalog.jsonb_build_object(
  'submission_id',s.id,'title',s.titolo,'english',s."desc",
  -- A proposed category's legacy placeholder is not an admin decision.
  'category',case when m.proposed_category is not null and m.reviewed_kind is distinct from 'existing' then null else s.categoria end,
  'language',m.language,'local_description',m.local_description,'proposed_category',m.proposed_category,
  'review_revision',m.review_revision,'reviewed_kind',m.reviewed_kind,
  'reviewed_category_key',m.reviewed_category_key,'reviewed_category_name',m.reviewed_category_name
 ) into result
 from public.game9k_submissions s join public.game9k_submission_multilingual m on m.submission_id=s.id
 where s.id=p_submission and s.status='pending';
 return result;
end $$;
revoke all on function public.game9k_prepare_multilingual_review_snapshot(uuid,uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_review_snapshot(uuid,uuid) from service_role; end if;
end $$;
