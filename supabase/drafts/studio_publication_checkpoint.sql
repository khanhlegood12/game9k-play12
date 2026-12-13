-- ISOLATED EXPERIMENT ONLY; not a migration and never apply to live projects.
-- Requires the details and compatible claim drafts. This validates one exact
-- snapshot and admin membership in a single transaction, but cannot hold locks
-- over a GitHub request, prevent later revocation, or authorize a merge.
create function public.game9k_publication_checkpoint_draft(
 p_expected_admin uuid,p_submission uuid,p_expected_revision uuid,
 p_submission_snapshot jsonb,p_details_snapshot jsonb
) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.game9k_submissions%rowtype; d public.game9k_submission_details_draft%rowtype;
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_submission is null or p_expected_revision is null then
  raise exception 'Publication checkpoint unavailable';
 end if;
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Same lock ordering as the compatible claim: membership, parent, details.
 -- A committed revocation before this transaction cannot pass this checkpoint;
 -- a revocation waiting for this transaction may commit immediately afterward.
 perform 1 from public.game9k_admins where user_id=auth.uid() for key share;
 if not found then raise exception 'Publication checkpoint unavailable'; end if;
 select * into s from public.game9k_submissions where id=p_submission for update;
 if not found or s.status<>'pr_creating' or s.reviewed_by is distinct from auth.uid() then raise exception 'Publication checkpoint unavailable'; end if;
 select * into d from public.game9k_submission_details_draft where submission_id=s.id for update;
 if not found or d.category_reviewed is not true or d.review_revision is distinct from p_expected_revision then raise exception 'Publication checkpoint unavailable'; end if;
 -- Exact JSON equality ensures missing fields, additional fields, and nulls
 -- cannot silently compare as equal. Never accept a client-provided subset.
 if p_submission_snapshot is distinct from jsonb_build_object(
  'id',s.id,'studio_user_id',s.studio_user_id,'studio_profile_id',s.studio_profile_id,
  'status',s.status,'studio_name',s.studio_name,'titolo',s.titolo,'url',s.url,
  'img',s.img,'desc',s."desc",'categoria',s.categoria
 ) or p_details_snapshot is distinct from jsonb_build_object(
  'submission_id',d.submission_id,'review_revision',d.review_revision,'category_reviewed',d.category_reviewed,
  'reviewed_category_name',d.reviewed_category_name,'proposed_category',d.proposed_category,
  'language',d.language,'local_description',d.local_description
 ) then raise exception 'Publication checkpoint unavailable'; end if;
 return true;
end $$;
revoke all on function public.game9k_publication_checkpoint_draft(uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.game9k_publication_checkpoint_draft(uuid,uuid,uuid,jsonb,jsonb) to authenticated;
