-- Staging-only schema preparation. Review migration history and rollout before
-- applying to any target; this does NOT enable new categories or submissions.
-- The original categoria CHECK intentionally remains in force. Registry updates
-- and synchronization with published Git/catalog data are not implemented.
create table public.game9k_category_registry (
 category_key text primary key check (char_length(category_key)<=60 and category_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
insert into public.game9k_category_registry(category_key) values
 ('puzzle'),('shooter'),('arcade'),('match-3'),('memory'),('trivia'),('girls'),('sports'),('soccer'),('racing'),('card'),('solitaire'),('adventure'),('platformer'),('2048'),('stickman');
alter table public.game9k_category_registry enable row level security;
revoke all on public.game9k_category_registry from public,anon,authenticated;
-- Supabase may configure default table privileges for service_role. The role
-- must not gain registry write authority merely from those defaults.
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
  revoke all on public.game9k_category_registry from service_role;
 end if;
end $$;
-- Validates historical rows against the same original 16 keys. A mismatch
-- aborts the migration; it is never silently repaired or backfilled.
alter table public.game9k_submissions add constraint game9k_submissions_category_registry_fkey
 foreign key (categoria) references public.game9k_category_registry(category_key) on update restrict on delete restrict;
