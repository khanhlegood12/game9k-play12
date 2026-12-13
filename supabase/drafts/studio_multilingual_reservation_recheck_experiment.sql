-- LOCAL EXPERIMENT ONLY. No grant, no migration, no publication authorization.
-- Requires both multilingual reservation and catalog fixture experiments.
-- A successful return describes one local transaction snapshot only. The SHA
-- is an unverified fixture assertion; locks release on transaction completion.
create function public.game9k_multilingual_reservation_recheck_experiment(
 p_admin uuid,p_submission uuid,p_revision uuid,p_expected_sha text
) returns boolean language plpgsql security definer set search_path='' as $$
declare d public.game9k_submission_multilingual%rowtype; r public.game9k_multilingual_reservations_experiment%rowtype;
begin
 if auth.uid() is null or p_admin is distinct from auth.uid() or p_submission is null or p_revision is null or p_expected_sha is null or p_expected_sha !~ '^[0-9a-f]{40}$' then raise exception 'Reservation recheck unavailable'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Same order as the experimental review path: singleton, membership,
 -- submission, metadata, reservation, fixture. These are transaction locks,
 -- not a cross-system GitHub or publication lock.
 perform 1 from public.game9k_multilingual_reservation_guard_experiment where id=true for update;
 if not found then raise exception 'Reservation recheck unavailable'; end if;
 perform 1 from public.game9k_admins where user_id=auth.uid() for share;
 if not found then raise exception 'Reservation recheck unavailable'; end if;
 perform 1 from public.game9k_submissions where id=p_submission and status='pending' for update;
 if not found then raise exception 'Reservation recheck unavailable'; end if;
 select * into d from public.game9k_submission_multilingual where submission_id=p_submission for update;
 if not found or d.review_revision is distinct from p_revision or d.reviewed_kind is distinct from 'new' or d.proposed_category is null then raise exception 'Reservation recheck unavailable'; end if;
 select * into r from public.game9k_multilingual_reservations_experiment where submission_id=p_submission for share;
 if not found or r.category_key is distinct from d.reviewed_category_key or r.category_name is distinct from d.reviewed_category_name then raise exception 'Reservation recheck unavailable'; end if;
 -- No writes means the index's insertion trigger does not run: explicitly
 -- validate ICU and server versions before checking names in the fixture.
 if not exists(select 1 from public.game9k_multilingual_reservation_collation_experiment s join pg_catalog.pg_collation c on c.oid='pg_catalog."und-x-icu"'::pg_catalog.regcollation
 where s.id and c.collprovider='i' and c.collisdeterministic and s.icu_version=c.collversion and s.icu_version=pg_catalog.pg_collation_actual_version(c.oid) and s.server_version=pg_catalog.current_setting('server_version_num')) then raise exception 'Category collation unavailable'; end if;
 perform public.game9k_multilingual_catalog_check_experiment(r.category_key,r.category_name,p_expected_sha);
 return true;
end $$;
revoke all on function public.game9k_multilingual_reservation_recheck_experiment(uuid,uuid,uuid,text) from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_multilingual_reservation_recheck_experiment(uuid,uuid,uuid,text) from service_role; end if; end $$;
