-- Disabled server-side preparation only: no execute rights are granted to
-- client or service roles. Do not deploy without reconciliation and review.
-- The old PR path remains blocked by the preceding multilingual guard.

alter table public.game9k_submission_multilingual add column proposed_category text;
alter table public.game9k_submission_multilingual add constraint game9k_multilingual_proposal_check check (
 proposed_category is null or (pg_catalog.char_length(proposed_category) between 1 and 100
  and public.game9k_multilingual_trim(proposed_category)<>'' and proposed_category !~ '[[:cntrl:]]')
);

-- The receipt stores a per-request digest rather than a second plaintext copy.
-- A digest is not anonymous: it can still leak information to a privileged
-- observer. A future retention/deletion policy is required before activation.
create table public.game9k_multilingual_requests (
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload_digest bytea,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 created_at timestamptz not null default pg_catalog.clock_timestamp(),
 primary key(owner_id,request_id),
 check ((submission_id is null and payload_digest is null) or (submission_id is not null and payload_digest is not null and pg_catalog.octet_length(payload_digest)=32))
);
create index game9k_multilingual_requests_owner_time on public.game9k_multilingual_requests(owner_id,created_at desc);
create index game9k_multilingual_requests_submission on public.game9k_multilingual_requests(submission_id) where submission_id is not null;
alter table public.game9k_multilingual_requests enable row level security;
revoke all on public.game9k_multilingual_requests from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on public.game9k_multilingual_requests from service_role; end if;
end $$;

create function public.game9k_multilingual_redact_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_multilingual_requests set submission_id=null,payload_digest=null where submission_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_multilingual_redact_request() from public,anon,authenticated;
create trigger game9k_multilingual_redact_request before delete on public.game9k_submissions
for each row execute function public.game9k_multilingual_redact_request();

create function public.game9k_prepare_multilingual_submission(
 p_expected_user uuid,p_request_id uuid,p_studio text,p_title text,p_url text,p_image text,p_english text,
 p_language text,p_local text,p_category text,p_proposal text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_digest bytea; v_existing public.game9k_multilingual_requests%rowtype; v_id uuid; v_category text; v_url text; v_authority text;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() or p_request_id is null then raise exception 'Not authorized'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Bound the raw text before hashing or trimming. PostgreSQL rejects NUL and
 -- malformed encoding; a later API integration must reconcile JS/URL parsing.
 if p_studio is null or public.game9k_multilingual_trim(p_studio)='' or public.game9k_multilingual_utf16_length(p_studio)>100 or
    p_title is null or public.game9k_multilingual_trim(p_title)='' or public.game9k_multilingual_utf16_length(p_title)>120 or
    p_english is null or public.game9k_multilingual_trim(p_english)='' or public.game9k_multilingual_utf16_length(p_english)>3000 or
    p_language is null or p_language not in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it') or
    (p_language='en' and p_local is not null) or
    (p_language<>'en' and (p_local is null or public.game9k_multilingual_trim(p_local)='' or public.game9k_multilingual_utf16_length(p_local)>3000)) then
  raise exception 'Invalid submission text';
 end if;
 foreach v_url in array array[p_url,p_image] loop
  if v_url is null or public.game9k_multilingual_utf16_length(v_url)>2048 or v_url !~ '^https://[^[:space:]]+$' or pg_catalog.strpos(v_url,pg_catalog.chr(92))>0 then raise exception 'Invalid URL'; end if;
  v_authority:=pg_catalog.substring(v_url,'^https://([^/?#]+)');
  if v_authority is null or pg_catalog.strpos(v_authority,'@')>0 then raise exception 'Invalid URL'; end if;
 end loop;
 if (p_category is null)=(p_proposal is null) then raise exception 'Choose category or proposal'; end if;
 if p_category is not null then
  if pg_catalog.char_length(p_category)>60 or p_category !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid category'; end if;
 else
  if public.game9k_multilingual_trim(p_proposal)='' or pg_catalog.char_length(p_proposal)>100 or p_proposal ~ '[[:cntrl:]]' then raise exception 'Invalid proposal'; end if;
 end if;
 v_digest:=pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_array(p_expected_user,p_request_id,p_studio,p_title,p_url,p_image,p_english,p_language,p_local,p_category,p_proposal)::text,'UTF8'));
 -- Per-owner lock serializes quota, exact retries and receipt creation.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 190243));
 select * into v_existing from public.game9k_multilingual_requests where owner_id=auth.uid() and request_id=p_request_id for update;
 if found then
  if v_existing.submission_id is null then raise exception 'Submission no longer available'; end if;
  if v_existing.payload_digest is distinct from v_digest then raise exception 'Request key conflict'; end if;
  return v_existing.submission_id;
 end if;
 if (select count(*) from public.game9k_multilingual_requests where owner_id=auth.uid() and created_at>pg_catalog.clock_timestamp()-interval '24 hours')>=20 then raise exception 'Submission limit reached'; end if;
 if p_category is not null then
  if not exists(select 1 from public.game9k_category_registry where category_key=p_category) then raise exception 'Category unavailable'; end if;
  v_category:=p_category;
 else
  -- Placeholder is not a decision and must never be presented as one. The
  -- preceding migration blocks legacy PR claims for every metadata row.
  v_category:='puzzle';
 end if;
 insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria)
 values(auth.uid(),p_studio,public.game9k_multilingual_trim(p_title),p_url,p_image,public.game9k_multilingual_trim(p_english),v_category) returning id into v_id;
 insert into public.game9k_submission_multilingual(submission_id,language,local_description,proposed_category)
 values(v_id,p_language,case when p_language='en' then null else public.game9k_multilingual_trim(p_local) end,case when p_proposal is null then null else public.game9k_multilingual_trim(p_proposal) end);
 insert into public.game9k_multilingual_requests(owner_id,request_id,payload_digest,submission_id) values(auth.uid(),p_request_id,v_digest,v_id);
 return v_id;
end $$;
revoke all on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text) from service_role; end if;
end $$;
