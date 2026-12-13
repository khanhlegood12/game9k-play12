-- ISOLATED PROTOTYPE ONLY. Do not deploy: catalog publication, category
-- registry synchronization, UI, and GitHub PR integration are not connected.
-- This changes submission behavior and must be reviewed together with those
-- pieces and the target database migration history before production use.

create table public.game9k_category_registry_draft (
 category_key text primary key check (category_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(category_key)<=60)
);
insert into public.game9k_category_registry_draft(category_key) values
 ('puzzle'),('shooter'),('arcade'),('match-3'),('memory'),('trivia'),('girls'),('sports'),('soccer'),('racing'),('card'),('solitaire'),('adventure'),('platformer'),('2048'),('stickman');
alter table public.game9k_category_registry_draft enable row level security;
revoke all on public.game9k_category_registry_draft from public, anon, authenticated;

-- This isolated experiment has its own toy registry. It deliberately removes
-- the staged production FK in its disposable schema; it must never be applied
-- as a production migration or be treated as a registry synchronization path.
alter table public.game9k_submissions drop constraint if exists game9k_submissions_category_registry_fkey;
alter table public.game9k_submissions drop constraint game9k_submissions_categoria_check;
alter table public.game9k_submissions add constraint game9k_submissions_categoria_check
 check (categoria ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(categoria)<=60);

create table public.game9k_submission_details_draft (
 submission_id uuid primary key references public.game9k_submissions(id) on delete cascade,
 language text not null check (language in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it')),
 local_description text,
 proposed_category text,
 reviewed_category_name text,
 review_revision uuid not null default gen_random_uuid(),
 category_reviewed boolean not null default false,
 check ((language='en' and local_description is null) or
        (language<>'en' and local_description is not null and char_length(btrim(local_description)) between 1 and 3000)),
 check (proposed_category is null or char_length(btrim(proposed_category)) between 1 and 100),
 check (reviewed_category_name is null or char_length(btrim(reviewed_category_name)) between 1 and 100)
);
-- Serialize prototype review decisions across submissions before taking any
-- submission row lock. This intentionally favors safety over throughput.
create table public.game9k_category_decision_guard_draft (id boolean primary key check (id));
insert into public.game9k_category_decision_guard_draft values(true);
alter table public.game9k_category_decision_guard_draft enable row level security;
revoke all on public.game9k_category_decision_guard_draft from public,anon,authenticated;

-- Prototype reservations prevent two in-flight proposals from choosing the same
-- key or case-insensitive name. Release, publication and reconciliation are
-- deliberately not implemented; this table must not be deployed as-is.
create table public.game9k_category_reservations_draft (
 category_key text primary key,
 category_name text not null,
 submission_id uuid not null unique references public.game9k_submissions(id) on delete cascade
);
-- Normalize compatibility forms and use locale-neutral ICU lowercasing, then
-- bytewise C collation for uniqueness. This fails closed if ICU is unavailable.
-- ICU/Unicode versions may still differ from JavaScript and across upgrades;
-- published names and all other writer paths are not covered by this index.
create unique index game9k_category_reservations_name_draft on public.game9k_category_reservations_draft(
 (pg_catalog.lower(pg_catalog.normalize(pg_catalog.btrim(category_name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), 'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C")
);
alter table public.game9k_category_reservations_draft enable row level security;
revoke all on public.game9k_category_reservations_draft from public,anon,authenticated;

-- Freeze the environment used to build the expression index. A plain
-- ALTER COLLATION REFRESH VERSION must not silently bless the old index. A
-- reviewed future rebuild would need to resolve collisions before advancing
-- this snapshot; no automated production repair is provided here.
create table public.game9k_category_collation_snapshot_draft (
 id boolean primary key check(id),
 icu_version text not null,
 server_version text not null
);
insert into public.game9k_category_collation_snapshot_draft(id,icu_version,server_version)
 select true,c.collversion,pg_catalog.current_setting('server_version_num')
 from pg_catalog.pg_collation c
 where c.oid='pg_catalog."und-x-icu"'::pg_catalog.regcollation
   and c.collprovider='i' and c.collisdeterministic and c.collversion is not null
   and c.collversion=pg_catalog.pg_collation_actual_version(c.oid);
do $$ begin
 if not exists(select 1 from public.game9k_category_collation_snapshot_draft where id=true) then
  raise exception 'Category collation unavailable';
 end if;
end $$;
alter table public.game9k_category_collation_snapshot_draft enable row level security;
revoke all on public.game9k_category_collation_snapshot_draft from public,anon,authenticated;

create function public.game9k_guard_category_collation_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(
  select 1 from public.game9k_category_collation_snapshot_draft s
  join pg_catalog.pg_collation c on c.oid='pg_catalog."und-x-icu"'::pg_catalog.regcollation
  where s.id=true and c.collprovider='i' and c.collisdeterministic
    and s.icu_version=c.collversion
    and s.icu_version=pg_catalog.pg_collation_actual_version(c.oid)
    and s.server_version=pg_catalog.current_setting('server_version_num')
 ) then raise exception 'Category collation unavailable'; end if;
 return new;
end $$;
revoke all on function public.game9k_guard_category_collation_draft() from public,anon,authenticated;
-- Deletes remain possible for rejection and account/data removal. Any review
-- that needs a new reservation fails atomically, retaining the previous one.
create trigger game9k_guard_category_collation_draft before insert or update on public.game9k_category_reservations_draft
for each row execute function public.game9k_guard_category_collation_draft();

-- Append-only audit for review decisions. This stores no catalog publication
-- assertion: a review is not the same as a merged or deployed category.
create table public.game9k_category_review_history_draft (
 id bigint generated always as identity primary key,
 submission_id uuid not null references public.game9k_submissions(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id),
 category_key text not null,
 category_name text,
 revision uuid not null,
 created_at timestamptz not null default now()
);
alter table public.game9k_category_review_history_draft enable row level security;
revoke all on public.game9k_category_review_history_draft from public,anon,authenticated;
grant select on public.game9k_category_review_history_draft to authenticated;
create policy category_review_history_owner_admin_draft on public.game9k_category_review_history_draft for select to authenticated using
 (exists(select 1 from public.game9k_submissions s where s.id=submission_id and (s.studio_user_id=auth.uid() or public.game9k_is_admin())));

alter table public.game9k_submission_details_draft enable row level security;
revoke all on public.game9k_submission_details_draft from public, anon, authenticated;
grant select on public.game9k_submission_details_draft to authenticated;
create policy submission_details_owner_admin_draft on public.game9k_submission_details_draft for select to authenticated using
 (exists (select 1 from public.game9k_submissions s where s.id=submission_id and (s.studio_user_id=auth.uid() or public.game9k_is_admin())));

-- Direct legacy inserts may only use a category in the published registry.
-- A submission with details cannot be claimed until a category decision is
-- recorded. Row locking in PostgreSQL serializes this check with admin review.
create function public.game9k_submission_details_guard_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and not exists(select 1 from public.game9k_category_registry_draft r where r.category_key=new.categoria) then
   raise exception 'Category unavailable';
 end if;
 if tg_op='UPDATE' and old.status='pending' and new.status='pr_creating' and exists
    (select 1 from public.game9k_submission_details_draft d where d.submission_id=old.id and not d.category_reviewed) then
   raise exception 'Category review required';
 end if;
 return new;
end $$;
revoke all on function public.game9k_submission_details_guard_draft() from public,anon,authenticated;
create trigger game9k_submission_details_guard_draft before insert or update on public.game9k_submissions
for each row execute function public.game9k_submission_details_guard_draft();

-- A pending submission cannot have claimed a PR concurrently with rejection;
-- both mutations lock the same submission row. Do NOT release on pr_closed:
-- a PR can be reopened, and DB status is not by itself proof of GitHub state.
create function public.game9k_category_rejected_release_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.status='pending' and new.status='rejected' then
  delete from public.game9k_category_reservations_draft where submission_id=new.id;
 end if;
 return new;
end $$;
revoke all on function public.game9k_category_rejected_release_draft() from public,anon,authenticated;
create trigger game9k_category_rejected_release_draft after update of status on public.game9k_submissions
for each row execute function public.game9k_category_rejected_release_draft();


-- Match the ECMAScript String.trim whitespace set, independent of database
-- collation. This is also used to trim proposed and reviewed category names.
create function public.game9k_trim_description_draft(value text) returns text
language sql immutable strict set search_path='' as $$
 select pg_catalog.btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
revoke all on function public.game9k_trim_description_draft(text) from public,anon,authenticated;

-- Match browser textarea maxLength and the existing catalog validator: each
-- supplementary Unicode code point occupies two UTF-16 code units. Raw input
-- is counted before trimming, matching the JavaScript helper.
create function public.game9k_utf16_length_draft(value text) returns integer
language sql immutable strict set search_path='' as $$
 select pg_catalog.char_length(value) + pg_catalog.char_length(pg_catalog.regexp_replace(value, U&'[^\+010000-\+10FFFF]', '', 'g'))
$$;
revoke all on function public.game9k_utf16_length_draft(text) from public,anon,authenticated;

create function public.game9k_submit_game_details_draft(
 p_expected_user uuid,p_studio text,p_title text,p_url text,p_image text,p_english text,
 p_language text,p_local text,p_category text,p_proposal text
) returns uuid language plpgsql security definer set search_path='' as $$
declare id uuid; chosen text;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() then raise exception 'Not authorized'; end if;
 if p_language is null or p_language not in ('vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it') or
    p_english is null or public.game9k_trim_description_draft(p_english)='' or public.game9k_utf16_length_draft(p_english)>3000 or
    (p_language<>'en' and (p_local is null or public.game9k_trim_description_draft(p_local)='' or public.game9k_utf16_length_draft(p_local)>3000)) or
    (p_language='en' and p_local is not null) then raise exception 'Invalid descriptions'; end if;
 if (p_category is null)=(p_proposal is null) then raise exception 'Choose category or proposal'; end if;
 if p_category is not null then
   if not exists(select 1 from public.game9k_category_registry_draft where category_key=p_category) then raise exception 'Category unavailable'; end if;
   chosen:=p_category;
 else
   if char_length(public.game9k_trim_description_draft(p_proposal)) not between 1 and 100 or public.game9k_trim_description_draft(p_proposal) ~ '[[:cntrl:]]' then raise exception 'Invalid proposal'; end if;
   -- Placeholder is never a reviewed decision and cannot reach PR creation.
   chosen:='puzzle';
 end if;
 insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria)
 values(auth.uid(),p_studio,p_title,p_url,p_image,public.game9k_trim_description_draft(p_english),chosen) returning game9k_submissions.id into id;
 insert into public.game9k_submission_details_draft(submission_id,language,local_description,proposed_category)
 values(id,p_language,case when p_language='en' then null else public.game9k_trim_description_draft(p_local) end,case when p_proposal is null then null else public.game9k_trim_description_draft(p_proposal) end);
 return id;
end $$;
revoke all on function public.game9k_submit_game_details_draft(uuid,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.game9k_submit_game_details_draft(uuid,text,text,text,text,text,text,text,text,text) to authenticated;

create function public.game9k_review_category_draft(p_submission uuid,p_revision uuid,p_key text,p_new_name text,p_expected_admin uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.game9k_submission_details_draft%rowtype; new_revision uuid:=gen_random_uuid();
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or not public.game9k_is_admin() then raise exception 'Not authorized'; end if;
 -- All category reviews acquire this guard before their submission row, so
 -- two pending edits cannot each delete one reservation and deadlock swapping.
 perform 1 from public.game9k_category_decision_guard_draft where id=true for update;
 if not found then raise exception 'Category guard unavailable'; end if;
 -- Claim/reject operations lock only the submission and never acquire guard.
 perform 1 from public.game9k_submissions where id=p_submission and status='pending' for update;
 if not found then raise exception 'Submission unavailable'; end if;
 select * into d from public.game9k_submission_details_draft where submission_id=p_submission for update;
 if not found or p_revision is null or d.review_revision<>p_revision then raise exception 'Category review stale'; end if;
 if p_key is null or char_length(p_key)>60 or p_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid category'; end if;
 -- Pending decisions can be revised with the latest revision. Release the
 -- previous reservation transactionally; on validation/conflict rollback it is
 -- restored automatically. The PR-claim row lock prevents edits after claim.
 delete from public.game9k_category_reservations_draft where submission_id=p_submission;
 if p_new_name is null then
   if not exists(select 1 from public.game9k_category_registry_draft where category_key=p_key) then raise exception 'Category unavailable'; end if;
 else
   if d.proposed_category is null or char_length(public.game9k_trim_description_draft(p_new_name)) not between 1 and 100 or public.game9k_trim_description_draft(p_new_name) ~ '[[:cntrl:]]' or
      exists(select 1 from public.game9k_category_registry_draft where category_key=p_key) then raise exception 'Invalid proposed category'; end if;
   -- Unique constraints arbitrate concurrent reviews on different submissions.
   begin
    insert into public.game9k_category_reservations_draft(category_key,category_name,submission_id)
    values(p_key,public.game9k_trim_description_draft(p_new_name),p_submission);
   exception when unique_violation then raise exception 'Category reservation conflict'; end;
 end if;
 update public.game9k_submissions set categoria=p_key where id=p_submission;
 update public.game9k_submission_details_draft set category_reviewed=true,reviewed_category_name=case when p_new_name is null then null else public.game9k_trim_description_draft(p_new_name) end,review_revision=new_revision where submission_id=p_submission;
 insert into public.game9k_category_review_history_draft(submission_id,reviewer_id,category_key,category_name,revision)
 values(p_submission,auth.uid(),p_key,case when p_new_name is null then null else public.game9k_trim_description_draft(p_new_name) end,new_revision);
 return new_revision;
end $$;
revoke all on function public.game9k_review_category_draft(uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.game9k_review_category_draft(uuid,uuid,text,text,uuid) to authenticated;
