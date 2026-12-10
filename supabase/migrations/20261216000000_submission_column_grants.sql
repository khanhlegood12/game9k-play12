-- Application owner reads no longer need pr_url. Admins read via an
-- authorization-checked RPC; Edge service_role retains its existing access.
-- Column privileges are additive, so revoke the table grant before granting a
-- fixed allowlist; new columns do not become readable by default.
revoke select on public.game9k_submissions from authenticated;
revoke select (pr_url) on public.game9k_submissions from authenticated;
grant select (id,studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,rejection_reason,created_at,reviewed_at,reviewed_by,studio_profile_id)
on public.game9k_submissions to authenticated;
