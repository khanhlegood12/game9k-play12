-- Read-only checks. Run with an administrative database connection.
-- A true owner_can_read_pr_url means column restriction is not effective.
select
  has_table_privilege('authenticated', 'public.game9k_submissions', 'SELECT') as authenticated_table_select,
  has_column_privilege('authenticated', 'public.game9k_submissions', 'pr_url', 'SELECT') as owner_can_read_pr_url,
  has_column_privilege('authenticated', 'public.game9k_submissions', 'status', 'SELECT') as owner_can_read_status,
  has_column_privilege('service_role', 'public.game9k_submissions', 'pr_url', 'SELECT') as service_can_read_pr_url,
  has_function_privilege('authenticated', 'public.game9k_admin_submissions()', 'EXECUTE') as authenticated_can_call_admin_rpc,
  has_function_privilege('anon', 'public.game9k_admin_submissions()', 'EXECUTE') as anon_can_call_admin_rpc,
  has_function_privilege('authenticated', 'public.game9k_submission_pr_matches(uuid,text,text)', 'EXECUTE') as authenticated_can_call_match_rpc;
