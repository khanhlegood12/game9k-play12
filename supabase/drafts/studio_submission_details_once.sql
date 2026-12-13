-- ISOLATED PROTOTYPE ONLY; depends on studio_submission_details.sql.
-- Not a migration. Do not deploy or connect to real data. The retention,
-- category publication, client durable key storage and rollout are unresolved.

create table public.game9k_submission_detail_requests_draft (
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(owner_id,request_id)
);
create index game9k_submission_detail_requests_time_draft on public.game9k_submission_detail_requests_draft(owner_id,created_at desc);
create index game9k_submission_detail_requests_submission_draft on public.game9k_submission_detail_requests_draft(submission_id) where submission_id is not null;
alter table public.game9k_submission_detail_requests_draft enable row level security;
revoke all on public.game9k_submission_detail_requests_draft from public,anon,authenticated;

-- Erase copied content on deletion but keep the key as a tombstone. A retry
-- must not silently recreate a game after a delete; transaction rollback
-- restores both the submission and its request receipt.
create function public.game9k_redact_detail_request_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_submission_detail_requests_draft set payload=null,submission_id=null where submission_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_redact_detail_request_draft() from public,anon,authenticated;
create trigger game9k_redact_detail_request_draft before delete on public.game9k_submissions
for each row execute function public.game9k_redact_detail_request_draft();

-- One exact request identity includes the active local language, its text and
-- category choice/proposal, not just the English content. This preserves an
-- unambiguous retry after a response is lost. The caller is responsible for
-- retaining its request ID and exact payload safely across a retry.
create function public.game9k_submit_game_details_once_draft(
 p_expected_user uuid,p_request_id uuid,p_studio text,p_title text,p_url text,p_image text,p_english text,
 p_language text,p_local text,p_category text,p_proposal text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_inserted boolean; v_existing public.game9k_submission_detail_requests_draft%rowtype; v_payload jsonb;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() or p_request_id is null then raise exception 'Not authorized'; end if;
 -- The per-owner quota reads after waiting on an advisory lock. Reject fixed
 -- snapshots: under REPEATABLE READ the count can be stale after that wait.
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 v_payload:=jsonb_build_array(p_studio,p_title,p_url,p_image,p_english,p_language,p_local,p_category,p_proposal);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 190242));
 if not exists(select 1 from public.game9k_submission_detail_requests_draft where owner_id=auth.uid() and request_id=p_request_id)
    and (select count(*) from public.game9k_submission_detail_requests_draft where owner_id=auth.uid() and created_at>clock_timestamp()-interval '24 hours') >= 20 then
  raise exception 'Submission limit reached';
 end if;
 insert into public.game9k_submission_detail_requests_draft(owner_id,request_id,payload) values(auth.uid(),p_request_id,v_payload) on conflict do nothing;
 v_inserted:=found;
 if v_inserted then
  -- The inner RPC validates all fields, verifies the caller, and atomically
  -- links the current profile. Failure rolls back the reservation and receipt.
  v_id:=public.game9k_submit_game_details_draft(p_expected_user,p_studio,p_title,p_url,p_image,p_english,p_language,p_local,p_category,p_proposal);
  update public.game9k_submission_detail_requests_draft set submission_id=v_id where owner_id=auth.uid() and request_id=p_request_id;
  return v_id;
 end if;
 select * into v_existing from public.game9k_submission_detail_requests_draft where owner_id=auth.uid() and request_id=p_request_id for update;
 if not found then raise exception 'Request key conflict'; end if;
 if v_existing.submission_id is null then raise exception 'Submission no longer available'; end if;
 if v_existing.payload is distinct from v_payload then raise exception 'Request key conflict'; end if;
 return v_existing.submission_id;
end $$;
revoke all on function public.game9k_submit_game_details_once_draft(uuid,uuid,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.game9k_submit_game_details_once_draft(uuid,uuid,text,text,text,text,text,text,text,text,text) to authenticated;
-- This draft cutover prevents the prototype's unkeyed RPC from bypassing the
-- receipt. Legacy direct inserts remain a separate unresolved rollout issue.
revoke execute on function public.game9k_submit_game_details_draft(uuid,text,text,text,text,text,text,text,text,text) from authenticated;
