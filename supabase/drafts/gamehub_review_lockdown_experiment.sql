-- DISPOSABLE DATABASE EXPERIMENT ONLY. NOT A MIGRATION.
-- This is a deliberately disruptive, fail-closed maintenance barrier. It blocks
-- every row-level review insert/update/delete, INCLUDING fenced functions and
-- foreign-key cascades such as account deletion. No resume/grant procedure is
-- provided; never use on real users. Privileged writers can disable triggers,
-- change replication settings or TRUNCATE, so this is not an owner boundary.
begin;
create function public.game9k_hub_review_lockdown_trigger_draft() returns trigger
language plpgsql set search_path='' as $$
begin
 raise exception 'Review writes temporarily disabled';
end $$;
revoke all on function public.game9k_hub_review_lockdown_trigger_draft() from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on function public.game9k_hub_review_lockdown_trigger_draft() from service_role;
 end if;end$$;
-- CREATE TRIGGER takes a table lock. Previously committed writes are not undone;
-- statements already holding conflicting locks can delay this transaction.
create trigger game9k_hub_review_lockdown_draft before insert or update or delete on public.game9k_hub_reviews_draft for each row execute function public.game9k_hub_review_lockdown_trigger_draft();
revoke all on public.game9k_hub_reviews_draft,public.game9k_hub_review_slots_draft from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_reviews_draft,public.game9k_hub_review_slots_draft from service_role;
 end if;end$$;
drop function public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean);
drop function public.game9k_hub_delete_review_draft(uuid,uuid,uuid);
do $$
declare role_name text;relation_name text;privilege_name text;
begin
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if exists(select 1 from pg_catalog.pg_roles where rolname=role_name) then
   foreach relation_name in array array['public.game9k_hub_reviews_draft','public.game9k_hub_review_slots_draft'] loop
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
     if pg_catalog.has_table_privilege(role_name,relation_name,privilege_name) then raise exception 'Inherited table privilege prevents cutover';end if;
    end loop;
   end loop;
  end if;
 end loop;
end $$;
commit;
