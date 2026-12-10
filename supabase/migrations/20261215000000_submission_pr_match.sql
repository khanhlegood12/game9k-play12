-- Transitional check: lets the authorized verifier compare a discovered PR
-- without reading the stored URL. A boolean comparison is an oracle; GitHub
-- remains public and this is not a confidentiality guarantee.
create function public.game9k_submission_pr_matches(p_id uuid,p_status text,p_url text)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_id is null or p_status is null or p_status not in ('pr_open','pr_closed','pr_merged') or p_url is null or p_url !~ '^https://github\.com/khanhlegood2/giochi-playcombo/pull/[1-9][0-9]*$' then return false; end if;
 return exists(select 1 from public.game9k_submissions s where s.id=p_id and s.status=p_status and s.pr_url=p_url and (s.studio_user_id=auth.uid() or public.game9k_is_admin()));
end $$;
revoke all on function public.game9k_submission_pr_matches(uuid,text,text) from public,anon,authenticated;
grant execute on function public.game9k_submission_pr_matches(uuid,text,text) to authenticated;
