-- ISOLATED EXPERIMENT ONLY: not a migration, not deployed, no API grants.
-- Depends on the disabled multilingual preparation migrations. It does not
-- reserve against the published catalog or authorize claim/PR/publication.
-- All writers would have to follow this lock order in a future redesign.
create table public.game9k_multilingual_reservation_guard_experiment(id boolean primary key check(id));
insert into public.game9k_multilingual_reservation_guard_experiment values(true);
create table public.game9k_multilingual_reservations_experiment (
 category_key text primary key,
 category_name text not null,
 submission_id uuid not null unique references public.game9k_submissions(id) on delete cascade
);
create unique index game9k_multilingual_reservation_name_experiment on public.game9k_multilingual_reservations_experiment (
 (pg_catalog.lower(pg_catalog.normalize(public.game9k_multilingual_trim(category_name),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C")
);
create table public.game9k_multilingual_reservation_collation_experiment(id boolean primary key check(id),icu_version text not null,server_version text not null);
insert into public.game9k_multilingual_reservation_collation_experiment
 select true,c.collversion,pg_catalog.current_setting('server_version_num') from pg_catalog.pg_collation c
 where c.oid='pg_catalog."und-x-icu"'::pg_catalog.regcollation and c.collprovider='i' and c.collisdeterministic
 and c.collversion is not null and c.collversion=pg_catalog.pg_collation_actual_version(c.oid);
do $$ begin if not exists(select 1 from public.game9k_multilingual_reservation_collation_experiment) then raise exception 'Category collation unavailable'; end if; end $$;
alter table public.game9k_multilingual_reservation_guard_experiment enable row level security;
alter table public.game9k_multilingual_reservations_experiment enable row level security;
alter table public.game9k_multilingual_reservation_collation_experiment enable row level security;
revoke all on public.game9k_multilingual_reservation_guard_experiment,public.game9k_multilingual_reservations_experiment,public.game9k_multilingual_reservation_collation_experiment from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on public.game9k_multilingual_reservation_guard_experiment,public.game9k_multilingual_reservations_experiment,public.game9k_multilingual_reservation_collation_experiment from service_role; end if; end $$;

create function public.game9k_multilingual_reservation_collation_guard_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.game9k_multilingual_reservation_collation_experiment s join pg_catalog.pg_collation c on c.oid='pg_catalog."und-x-icu"'::pg_catalog.regcollation
 where s.id and c.collprovider='i' and c.collisdeterministic and s.icu_version=c.collversion and s.icu_version=pg_catalog.pg_collation_actual_version(c.oid) and s.server_version=pg_catalog.current_setting('server_version_num')) then raise exception 'Category collation unavailable'; end if;
 return new;
end $$;
revoke all on function public.game9k_multilingual_reservation_collation_guard_experiment() from public,anon,authenticated;
create trigger game9k_multilingual_reservation_collation_guard_experiment before insert or update on public.game9k_multilingual_reservations_experiment for each row execute function public.game9k_multilingual_reservation_collation_guard_experiment();

create function public.game9k_multilingual_reservation_reject_experiment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.status='pending' and new.status='rejected' then delete from public.game9k_multilingual_reservations_experiment where submission_id=new.id; end if;
 return new;
end $$;
revoke all on function public.game9k_multilingual_reservation_reject_experiment() from public,anon,authenticated;
create trigger game9k_multilingual_reservation_reject_experiment after update of status on public.game9k_submissions for each row execute function public.game9k_multilingual_reservation_reject_experiment();

-- Always acquire the singleton before calling the underlying reviewer, which
-- itself acquires the membership, receipt, submission and metadata locks. A
-- failed insert rolls back the decision, audit and receipt in the transaction.
-- Retry receipts are historical: never recreate a removed/superseded reservation.
create function public.game9k_multilingual_review_reserved_experiment(p_admin uuid,p_request uuid,p_submission uuid,p_revision uuid,p_kind text,p_key text,p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare previous boolean; result uuid;
begin
 if auth.uid() is null or p_admin is distinct from auth.uid() or p_request is null then raise exception 'Not authorized'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 perform 1 from public.game9k_multilingual_reservation_guard_experiment where id=true for update;
 if not found then raise exception 'Reservation guard unavailable'; end if;
 select exists(select 1 from public.game9k_multilingual_review_requests where reviewer_id=auth.uid() and request_id=p_request) into previous;
 result:=public.game9k_prepare_multilingual_category_review(p_admin,p_request,p_submission,p_revision,p_kind,p_key,p_name);
 if not previous then
  delete from public.game9k_multilingual_reservations_experiment where submission_id=p_submission;
  if p_kind='new' then
   begin
    insert into public.game9k_multilingual_reservations_experiment(category_key,category_name,submission_id) values(p_key,public.game9k_multilingual_trim(p_name),p_submission);
   exception when unique_violation then raise exception 'Category reservation conflict'; end;
  end if;
 end if;
 return result;
end $$;
revoke all on function public.game9k_multilingual_review_reserved_experiment(uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_multilingual_review_reserved_experiment(uuid,uuid,uuid,uuid,text,text,text) from service_role; end if; end $$;

-- Some Supabase installations configure explicit default function privileges.
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_multilingual_reservation_collation_guard_experiment(),public.game9k_multilingual_reservation_reject_experiment() from service_role;
end if; end $$;
