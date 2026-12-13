-- Disabled preparation only. No client/service role may read or call these
-- structures. Do not deploy without reviewing target history and rollout.
-- New-category collision, reservation, publication and synchronization are
-- unresolved. The preceding legacy-PR guard remains in place for every row.

alter table public.game9k_submission_multilingual
 add column review_revision uuid not null default gen_random_uuid(),
 add column reviewed_kind text,
 add column reviewed_category_key text,
 add column reviewed_category_name text;
alter table public.game9k_submission_multilingual add constraint game9k_multilingual_review_check check (
 (reviewed_kind is null and reviewed_category_key is null and reviewed_category_name is null) or
 (reviewed_kind is not null and reviewed_kind='existing' and reviewed_category_key is not null and reviewed_category_name is null) or
 (reviewed_kind is not null and reviewed_kind='new' and proposed_category is not null and reviewed_category_key is not null and reviewed_category_name is not null)
);
alter table public.game9k_submission_multilingual add constraint game9k_multilingual_review_key_check check (
 reviewed_category_key is null or (pg_catalog.char_length(reviewed_category_key)<=60 and reviewed_category_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
alter table public.game9k_submission_multilingual add constraint game9k_multilingual_review_name_check check (
 reviewed_category_name is null or (pg_catalog.char_length(reviewed_category_name) between 1 and 100 and public.game9k_multilingual_trim(reviewed_category_name)<>'' and reviewed_category_name !~ '[[:cntrl:]]')
);

create table public.game9k_multilingual_category_history (
 id bigint generated always as identity primary key,
 submission_id uuid not null references public.game9k_submissions(id) on delete cascade,
 reviewer_id uuid references auth.users(id) on delete set null,
 reviewed_kind text not null check(reviewed_kind in ('existing','new')),
 reviewed_key text not null,
 reviewed_name text,
 revision uuid not null,
 created_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table public.game9k_multilingual_category_history enable row level security;
revoke all on public.game9k_multilingual_category_history from public,anon,authenticated;

create table public.game9k_multilingual_review_requests (
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload_digest bytea,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 result_revision uuid,
 created_at timestamptz not null default pg_catalog.clock_timestamp(),
 primary key(reviewer_id,request_id),
 check ((submission_id is null and payload_digest is null and result_revision is null) or
        (submission_id is not null and payload_digest is not null and pg_catalog.octet_length(payload_digest)=32 and result_revision is not null))
);
create index game9k_multilingual_review_requests_time on public.game9k_multilingual_review_requests(reviewer_id,created_at desc);
create index game9k_multilingual_review_requests_submission on public.game9k_multilingual_review_requests(submission_id) where submission_id is not null;
alter table public.game9k_multilingual_review_requests enable row level security;
revoke all on public.game9k_multilingual_review_requests from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
  revoke all on public.game9k_multilingual_category_history,public.game9k_multilingual_review_requests from service_role;
 end if;
end $$;

create function public.game9k_multilingual_redact_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_multilingual_review_requests set submission_id=null,payload_digest=null,result_revision=null where submission_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_multilingual_redact_review() from public,anon,authenticated;
create trigger game9k_multilingual_redact_review before delete on public.game9k_submissions
for each row execute function public.game9k_multilingual_redact_review();

create function public.game9k_prepare_multilingual_category_review(
 p_expected_admin uuid,p_request_id uuid,p_submission uuid,p_expected_revision uuid,p_kind text,p_key text,p_name text
) returns uuid language plpgsql security definer set search_path='' as $$
declare d public.game9k_submission_multilingual%rowtype; receipt public.game9k_multilingual_review_requests%rowtype; digest bytea; next_revision uuid:=gen_random_uuid();
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_request_id is null then raise exception 'Not authorized'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- A locked membership row prevents a concurrent revocation from silently
 -- committing before this transaction's review has completed.
 perform 1 from public.game9k_admins where user_id=auth.uid() for share;
 if not found then raise exception 'Not authorized'; end if;
 if p_submission is null or p_expected_revision is null or p_kind not in ('existing','new') or p_kind is null or
    p_key is null or pg_catalog.char_length(p_key)>60 or p_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or
    (p_kind='existing' and p_name is not null) or
    (p_kind='new' and (p_name is null or pg_catalog.char_length(p_name)>100 or public.game9k_multilingual_trim(p_name)='' or p_name ~ '[[:cntrl:]]')) then
  raise exception 'Invalid category decision';
 end if;
 digest:=pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(p_expected_admin,p_request_id,p_submission,p_expected_revision,p_kind,p_key,p_name)::text,'UTF8'));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,190244));
 select * into receipt from public.game9k_multilingual_review_requests where reviewer_id=auth.uid() and request_id=p_request_id for update;
 if found then
  if receipt.submission_id is null then raise exception 'Decision no longer available'; end if;
  if receipt.payload_digest is distinct from digest then raise exception 'Request key conflict'; end if;
  -- Historical receipt only, not evidence of a current decision or permission
  -- to publish. A later decision can supersede this revision.
  return receipt.result_revision;
 end if;
 if (select count(*) from public.game9k_multilingual_review_requests where reviewer_id=auth.uid() and created_at>pg_catalog.clock_timestamp()-interval '24 hours')>=500 then raise exception 'Review limit reached'; end if;
 perform 1 from public.game9k_submissions where id=p_submission and status='pending' for update;
 if not found then raise exception 'Submission unavailable'; end if;
 select * into d from public.game9k_submission_multilingual where submission_id=p_submission for update;
 if not found or d.review_revision<>p_expected_revision then raise exception 'Category review stale'; end if;
 if p_kind='existing' then
  if not exists(select 1 from public.game9k_category_registry where category_key=p_key) then raise exception 'Category unavailable'; end if;
  -- Updates this submission only; it never renames the shared catalog.
  -- The original fixed category CHECK remains active until a later rollout.
  update public.game9k_submissions set categoria=p_key where id=p_submission;
 else
  if d.proposed_category is null or exists(select 1 from public.game9k_category_registry where category_key=p_key) then raise exception 'Invalid proposed category'; end if;
  -- Do not write the proposed key to categoria: it is not yet published.
  -- No collision reservation is implemented and legacy PR claim stays blocked.
 end if;
 update public.game9k_submission_multilingual set reviewed_kind=p_kind,reviewed_category_key=p_key,
  reviewed_category_name=case when p_kind='new' then public.game9k_multilingual_trim(p_name) else null end,review_revision=next_revision where submission_id=p_submission;
 insert into public.game9k_multilingual_category_history(submission_id,reviewer_id,reviewed_kind,reviewed_key,reviewed_name,revision)
 values(p_submission,auth.uid(),p_kind,p_key,case when p_kind='new' then public.game9k_multilingual_trim(p_name) else null end,next_revision);
 insert into public.game9k_multilingual_review_requests(reviewer_id,request_id,payload_digest,submission_id,result_revision) values(auth.uid(),p_request_id,digest,p_submission,next_revision);
 return next_revision;
end $$;
revoke all on function public.game9k_prepare_multilingual_category_review(uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_category_review(uuid,uuid,uuid,uuid,text,text,text) from service_role; end if;
end $$;
