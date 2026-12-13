-- ISOLATED PROTOTYPE ONLY. Depends on studio_submission_details.sql; not a
-- migration, not wired to UI/GitHub, never apply to live data. Retention,
-- quota, admin revocation, all legacy writers and rollout need further review.
create table public.game9k_category_review_requests_draft (
 admin_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 payload jsonb,
 result_revision uuid,
 created_at timestamptz not null default clock_timestamp(),
 primary key(admin_id,request_id)
);
create index game9k_category_review_requests_admin_time_draft on public.game9k_category_review_requests_draft(admin_id,created_at desc);
create index game9k_category_review_requests_submission_draft on public.game9k_category_review_requests_draft(submission_id) where submission_id is not null;
alter table public.game9k_category_review_requests_draft enable row level security;
revoke all on public.game9k_category_review_requests_draft from public,anon,authenticated;

-- Delete copied payload and revision, but retain the request identity so the
-- same key cannot be repurposed after deletion. Rollback restores both rows.
create function public.game9k_redact_category_review_request_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_category_review_requests_draft set submission_id=null,payload=null,result_revision=null where submission_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_redact_category_review_request_draft() from public,anon,authenticated;
create trigger game9k_redact_category_review_request_draft before delete on public.game9k_submissions
for each row execute function public.game9k_redact_category_review_request_draft();

-- Result is the revision produced by this historical decision, NOT a promise
-- that it is still current. The caller must re-read/compare current revision,
-- status and authorization before any follow-up action or PR claim.
create function public.game9k_review_category_once_draft(
 p_expected_admin uuid,p_request_id uuid,p_submission uuid,p_revision uuid,p_key text,p_new_name text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_payload jsonb; v_existing public.game9k_category_review_requests_draft%rowtype; v_revision uuid;
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_request_id is null then raise exception 'Not authorized'; end if;
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Protect membership through the whole transaction: revocation either wins
 -- first, or waits for this already-authorized decision to finish.
 perform 1 from public.game9k_admins where user_id=auth.uid() for key share;
 if not found then raise exception 'Not authorized'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 190243));
 v_payload:=jsonb_build_array(p_submission,p_revision,p_key,p_new_name);
 select * into v_existing from public.game9k_category_review_requests_draft where admin_id=auth.uid() and request_id=p_request_id for update;
 if found then
  if v_existing.submission_id is null then raise exception 'Decision no longer available'; end if;
  if v_existing.payload is distinct from v_payload then raise exception 'Request key conflict'; end if;
  if v_existing.result_revision is null then raise exception 'Decision unavailable'; end if;
  return v_existing.result_revision;
 end if;
 if (select count(*) from public.game9k_category_review_requests_draft where admin_id=auth.uid() and created_at>clock_timestamp()-interval '24 hours') >= 1000 then
  raise exception 'Review limit reached';
 end if;
 -- Lock the decision guard and submission BEFORE inserting the receipt. An
 -- early FK insert would take KEY SHARE on the submission before the guard;
 -- two reviewers could then deadlock while upgrading one of those row locks.
 v_revision:=public.game9k_review_category_draft(p_submission,p_revision,p_key,p_new_name,p_expected_admin);
 insert into public.game9k_category_review_requests_draft(admin_id,request_id,submission_id,payload,result_revision)
 values(auth.uid(),p_request_id,p_submission,v_payload,v_revision);
 return v_revision;
end $$;
revoke all on function public.game9k_review_category_once_draft(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.game9k_review_category_once_draft(uuid,uuid,uuid,uuid,text,text) to authenticated;
-- Prevent authenticated prototype users from bypassing the request fence.
-- The production cutover and all other writer paths remain unresolved.
revoke execute on function public.game9k_review_category_draft(uuid,uuid,text,text,uuid) from authenticated;
