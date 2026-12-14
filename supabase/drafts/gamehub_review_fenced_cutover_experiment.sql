-- ISOLATED DRAFT EXPERIMENT. NOT A MIGRATION. Apply only after both GameHub
-- drafts to a disposable database. Never use CASCADE or deploy to production.
-- Removes the two legacy, unfenced RPC entry points and revokes direct table
-- access. It does not provision fenced RPC grants, prove all users' effective
-- role memberships, stop privileged DB owners, cancel in-flight statements,
-- or establish a safe production deployment/rollback barrier.
begin;
revoke all on public.game9k_hub_reviews_draft,public.game9k_hub_review_slots_draft from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_reviews_draft,public.game9k_hub_review_slots_draft from service_role;
 end if;end$$;
-- Missing functions or unexpected dependent objects must abort the transaction.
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
