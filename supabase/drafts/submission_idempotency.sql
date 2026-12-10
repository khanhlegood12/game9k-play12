-- DRAFT ONLY: not applied to production. Retention, privacy, deletion and
-- concurrent operations need review before any migration.
create table public.game9k_submission_requests (
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),
 primary key (owner_id,request_id)
);
alter table public.game9k_submission_requests enable row level security;
revoke all on public.game9k_submission_requests from public,anon,authenticated;
create index game9k_submission_requests_owner_time_idx on public.game9k_submission_requests(owner_id,created_at desc);
create index game9k_submission_requests_submission_idx on public.game9k_submission_requests(submission_id) where submission_id is not null;

-- Preserve a key-only tombstone while erasing its content in the same
-- transaction as deletion. Rollback restores both submission and payload.
create function public.game9k_redact_submission_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_submission_requests set payload=null,submission_id=null where submission_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_redact_submission_request() from public,anon,authenticated;
create trigger game9k_redact_submission_request before delete on public.game9k_submissions
for each row execute function public.game9k_redact_submission_request();

-- Reservation, submission, triggers and receipt are one transaction. The
-- unique key serializes concurrent calls for the same owner and request.
create function public.game9k_submit_game_once(
 p_expected_user_id uuid,p_request_id uuid,p_studio_name text,p_title text,
 p_url text,p_img text,p_description text,p_category text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_inserted boolean; v_existing public.game9k_submission_requests%rowtype;
 v_payload jsonb;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id or p_request_id is null then
  raise exception 'Not authorized';
 end if;
 -- Reject malformed input before creating a reservation or copying a payload.
 -- These match the current submission table constraints; no trimming or URL
 -- normalization is performed because retries compare exact input.
 if p_studio_name is null or char_length(p_studio_name) not between 1 and 100
  or p_title is null or char_length(p_title) not between 1 and 120
  or p_description is null or char_length(p_description) not between 1 and 3000
  or p_url is null or char_length(p_url)>2048 or p_url !~ '^https://[^[:space:]]+$'
  or p_img is null or char_length(p_img)>2048 or p_img !~ '^https://[^[:space:]]+$'
  or p_category is null or p_category not in ('puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman') then
  raise exception 'Invalid submission';
 end if;
 -- A fixed-snapshot isolation level can count stale rows after waiting for the
 -- advisory lock. Fail closed instead of silently weakening the quota.
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 v_payload := jsonb_build_array(p_studio_name,p_title,p_url,p_img,p_description,p_category);
 -- Draft policy: at most 20 new keys per account in a rolling 24 hours.
 -- Serialize same-owner callers, including different-key calls, before the
 -- count. Hash collisions may reduce concurrency, never widen the quota.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 190241));
 if not exists(select 1 from public.game9k_submission_requests where owner_id=auth.uid() and request_id=p_request_id)
  and (select count(*) from public.game9k_submission_requests where owner_id=auth.uid() and created_at>clock_timestamp()-interval '24 hours') >= 20 then
  raise exception 'Submission limit reached';
 end if;
 insert into public.game9k_submission_requests(owner_id,request_id,payload)
 values(auth.uid(),p_request_id,v_payload) on conflict do nothing;
 v_inserted := found;
 if v_inserted then
  insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria)
  values(auth.uid(),p_studio_name,p_title,p_url,p_img,p_description,p_category) returning id into v_id;
  update public.game9k_submission_requests set submission_id=v_id where owner_id=auth.uid() and request_id=p_request_id;
  return v_id;
 end if;
 select * into v_existing from public.game9k_submission_requests where owner_id=auth.uid() and request_id=p_request_id for update;
 if not found then raise exception 'Request key conflict'; end if;
 -- A deleted submission leaves a key-only tombstone; no automatic recreation.
 if v_existing.submission_id is null then raise exception 'Submission no longer available'; end if;
 if v_existing.payload is distinct from v_payload then raise exception 'Request key conflict'; end if;
 return v_existing.submission_id;
end $$;
revoke all on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) to authenticated;
