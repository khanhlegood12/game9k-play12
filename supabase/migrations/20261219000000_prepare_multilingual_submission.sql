-- Schema preparation only. No client can insert or read these rows and no
-- submission/form/PR path uses them. Do not deploy without independent review
-- of migration drift, lock impact and rollout. Existing data is not backfilled.
-- The legacy claim path is blocked for any row carrying this metadata until a
-- future reviewed publication integration explicitly replaces that guard.

create function public.game9k_multilingual_trim(value text) returns text
language sql immutable strict set search_path='' as $$
 select pg_catalog.btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
create function public.game9k_multilingual_utf16_length(value text) returns integer
language sql immutable strict set search_path='' as $$
 select pg_catalog.char_length(value) + pg_catalog.char_length(pg_catalog.regexp_replace(value, U&'[^\+010000-\+10FFFF]', '', 'g'))
$$;
revoke all on function public.game9k_multilingual_trim(text) from public,anon,authenticated;
revoke all on function public.game9k_multilingual_utf16_length(text) from public,anon,authenticated;

create table public.game9k_submission_multilingual (
 submission_id uuid primary key references public.game9k_submissions(id) on delete cascade,
 language text not null check(language in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it')),
 local_description text,
 check ((language='en' and local_description is null) or
        (language<>'en' and local_description is not null and
         public.game9k_multilingual_trim(local_description)<>'' and
         public.game9k_multilingual_utf16_length(local_description)<=3000))
);
alter table public.game9k_submission_multilingual enable row level security;
revoke all on public.game9k_submission_multilingual from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
  revoke all on public.game9k_submission_multilingual from service_role;
 end if;
end $$;

-- Any eventual privileged writer must serialize with PR claims. All rows are
-- disabled for ordinary callers. Existing claimed or rejected submissions
-- cannot be retrofitted. Fixed-snapshot transactions are deliberately refused.
create function public.game9k_multilingual_pending_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 if tg_op='UPDATE' and new.submission_id is distinct from old.submission_id then raise exception 'Submission identity cannot change'; end if;
 perform 1 from public.game9k_submissions where id=new.submission_id and status='pending' for update;
 if not found then raise exception 'Submission unavailable'; end if;
 return new;
end $$;
revoke all on function public.game9k_multilingual_pending_guard() from public,anon,authenticated;
create trigger game9k_multilingual_pending_guard before insert or update on public.game9k_submission_multilingual
for each row execute function public.game9k_multilingual_pending_guard();

create function public.game9k_multilingual_legacy_claim_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.status='pending' and new.status='pr_creating' then
  -- A fixed snapshot could miss a metadata row committed after it was taken.
  if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
  if exists(select 1 from public.game9k_submission_multilingual where submission_id=old.id) then
   raise exception 'Multilingual publication unavailable';
  end if;
 end if;
 return new;
end $$;
revoke all on function public.game9k_multilingual_legacy_claim_guard() from public,anon,authenticated;
create trigger game9k_multilingual_legacy_claim_guard before update of status on public.game9k_submissions
for each row execute function public.game9k_multilingual_legacy_claim_guard();
