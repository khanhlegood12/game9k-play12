-- READ ONLY metadata inventory. Never performs migrations or changes data.
-- Run only on the authorized target; the output contains schema metadata,
-- not submission rows, credentials or user identities. A matching result is
-- necessary but not sufficient for release; see studio release documentation.
select jsonb_build_object(
 'format',1,
 'submission_table',to_regclass('public.game9k_submissions') is not null,
 'profile_table',to_regclass('public.game9k_studio_profiles') is not null,
 'details_draft_table',to_regclass('public.game9k_submission_details_draft') is not null,
 'link_trigger',coalesce((select t.tgenabled in ('O','A') and t.tgfoid=to_regprocedure('public.game9k_link_submission_profile()') and (t.tgtype & 7)=7 from pg_trigger t where t.tgrelid=to_regclass('public.game9k_submissions') and t.tgname='game9k_link_submission_profile' and not t.tgisinternal),false),
 'link_source_sha256',(select encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') from pg_proc p where p.oid=to_regprocedure('public.game9k_link_submission_profile()')),
 'link_security_definer',coalesce((select p.prosecdef from pg_proc p where p.oid=to_regprocedure('public.game9k_link_submission_profile()')),false),
 'link_fixed_search_path',coalesce((select p.proconfig @> array['search_path=""'] from pg_proc p where p.oid=to_regprocedure('public.game9k_link_submission_profile()')),false),
 'authenticated_table_select',case when to_regrole('authenticated') is null or to_regclass('public.game9k_submissions') is null then null else has_table_privilege('authenticated','public.game9k_submissions','SELECT') end,
 'authenticated_pr_url_select',case when to_regrole('authenticated') is null or to_regclass('public.game9k_submissions') is null or not exists(select 1 from pg_attribute where attrelid=to_regclass('public.game9k_submissions') and attname='pr_url' and not attisdropped) then null else has_column_privilege('authenticated','public.game9k_submissions','pr_url','SELECT') end,
 'submission_rls',coalesce((select c.relrowsecurity from pg_class c where c.oid=to_regclass('public.game9k_submissions')),false),
 'admin_read_function',to_regprocedure('public.game9k_admin_submissions()') is not null
) as inventory;
