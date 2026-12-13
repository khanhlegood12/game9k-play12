-- ISOLATED COMPATIBILITY EXPERIMENT ONLY. Depends on
-- studio_submission_details.sql; never apply to a live project. This is not a
-- migration or production rollout. Review migration ordering, privileges,
-- all other writers and the application/GitHub cutover before deployment.
--
-- Legacy rows retain their existing claim API. Rows with new details must use
-- the revision-fenced RPC. Both paths lock the same submission first, so an
-- authorized decision cannot change between checking its revision and claim.
-- This does not make a PR, authorize a GitHub operation, or verify publication.

-- Details may be attached only while the submission is still pending. Locking
-- the parent before insertion prevents a concurrent legacy claim from seeing
-- a row without details and then having details added after the claim commits.
-- Normal new submissions insert parent and details in a single transaction;
-- a future migration/backfill would still need separate authorization review.
create function public.game9k_guard_details_attachment_compat_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.game9k_submissions where id=new.submission_id and status='pending' for update;
 if not found then raise exception 'Submission unavailable for details'; end if;
 return new;
end $$;
revoke all on function public.game9k_guard_details_attachment_compat_draft() from public,anon,authenticated;
create trigger game9k_guard_details_attachment_compat_draft before insert on public.game9k_submission_details_draft
for each row execute function public.game9k_guard_details_attachment_compat_draft();

create or replace function public.game9k_claim_submission_pr(submission_id uuid)
returns public.game9k_submissions language plpgsql security definer set search_path='' as $$
declare s public.game9k_submissions%rowtype;
begin
 if auth.uid() is null then raise exception 'Not authorized'; end if;
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 perform 1 from public.game9k_admins where user_id=auth.uid() for key share;
 if not found then raise exception 'Not authorized'; end if;
 select * into s from public.game9k_submissions where id=submission_id for update;
 if not found or s.status not in ('pending','pr_creating','pr_open') then raise exception 'Submission not available for PR'; end if;
 -- After any row-lock wait, READ COMMITTED gives this statement a fresh view.
 -- A new-details insert and its parent submission commit atomically. Never
 -- silently let an old client claim a new row without the revision fence.
 if exists(select 1 from public.game9k_submission_details_draft d where d.submission_id=s.id) then raise exception 'Revision-fenced claim required'; end if;
 if s.status='pending' then
  update public.game9k_submissions set status='pr_creating',reviewed_at=now(),reviewed_by=auth.uid() where id=s.id returning * into s;
 end if;
 return s;
end $$;
revoke all on function public.game9k_claim_submission_pr(uuid) from public,anon,authenticated;
grant execute on function public.game9k_claim_submission_pr(uuid) to authenticated;

create function public.game9k_claim_reviewed_submission_compat_draft(
 p_expected_admin uuid,p_submission uuid,p_expected_revision uuid
) returns public.game9k_submissions language plpgsql security definer set search_path='' as $$
declare s public.game9k_submissions%rowtype; d public.game9k_submission_details_draft%rowtype;
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_expected_revision is null then raise exception 'Not authorized'; end if;
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 perform 1 from public.game9k_admins where user_id=auth.uid() for key share;
 if not found then raise exception 'Not authorized'; end if;
 select * into s from public.game9k_submissions where id=p_submission for update;
 if not found or s.status not in ('pending','pr_creating','pr_open') then raise exception 'Submission not available for PR'; end if;
 select * into d from public.game9k_submission_details_draft where submission_id=p_submission for update;
 if not found or not d.category_reviewed or d.review_revision is distinct from p_expected_revision then raise exception 'Category review stale'; end if;
 if s.status='pending' then
  update public.game9k_submissions set status='pr_creating',reviewed_at=now(),reviewed_by=auth.uid() where id=s.id returning * into s;
 end if;
 return s;
end $$;
revoke all on function public.game9k_claim_reviewed_submission_compat_draft(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.game9k_claim_reviewed_submission_compat_draft(uuid,uuid,uuid) to authenticated;
