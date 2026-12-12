-- DESIGN PROTOTYPE ONLY. Not a migration and not wired to the application.
-- Security, limits, retention, admin revocation, deletion and rollout must be
-- reviewed before applying anything to a shared database.
create table public.game9k_funding_round_requests (
 admin_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb,
 round_id uuid references public.game9k_funding_rounds(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),
 primary key (admin_id, request_id)
);
alter table public.game9k_funding_round_requests enable row level security;
revoke all on public.game9k_funding_round_requests from public, anon, authenticated;
create index game9k_funding_round_requests_admin_time_idx on public.game9k_funding_round_requests(admin_id, created_at desc);
create index game9k_funding_round_requests_round_idx on public.game9k_funding_round_requests(round_id) where round_id is not null;

-- Keep a key-only tombstone after a round is deleted, rather than silently
-- recreating it on retry. The deletion and redaction roll back together.
create function public.game9k_redact_funding_round_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.game9k_funding_round_requests set payload=null, round_id=null where round_id=old.id;
 return old;
end $$;
revoke all on function public.game9k_redact_funding_round_request() from public, anon, authenticated;
create trigger game9k_redact_funding_round_request before delete on public.game9k_funding_rounds
for each row execute function public.game9k_redact_funding_round_request();

-- Each admin/key pair can create at most one round. Exact retries return the
-- original ID, including after its status changes; changed content conflicts.
-- This does not deduplicate different keys or different admins.
create function public.game9k_create_funding_round_once(
 p_expected_admin_id uuid, p_request_id uuid, p_studio_name text,
 p_game_title text, p_version text, p_description text, p_status text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_inserted boolean; v_existing public.game9k_funding_round_requests%rowtype; v_payload jsonb;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_admin_id or p_request_id is null or not public.game9k_is_admin() then
  raise exception 'Not authorized';
 end if;
 if p_studio_name is null or char_length(p_studio_name) not between 1 and 120 or p_studio_name !~ '[^[:space:]]'
  or p_game_title is null or char_length(p_game_title) not between 1 and 120 or p_game_title !~ '[^[:space:]]'
  or p_version is null or char_length(p_version) not between 1 and 120 or p_version !~ '[^[:space:]]'
  or p_description is null or char_length(p_description) not between 1 and 3000 or p_description !~ '[^[:space:]]'
  or p_status is null or p_status not in ('draft','open','closed') then
  raise exception 'Invalid round';
 end if;
 -- A fixed snapshot can count stale rows after waiting on the quota lock.
 if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 v_payload := jsonb_build_array(p_studio_name,p_game_title,p_version,p_description,p_status);
 -- Provisional limit: 20 new keys per admin per rolling 24 hours, tombstones
 -- included. Same-admin calls serialize so concurrent keys cannot exceed it.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 920241));
 -- Serialize authorization with membership removal: if revocation wins the
 -- row lock, the waiting request must not create or replay a receipt.
 perform 1 from public.game9k_admins where user_id=auth.uid() for key share;
 if not found then raise exception 'Not authorized'; end if;
 if not exists(select 1 from public.game9k_funding_round_requests where admin_id=auth.uid() and request_id=p_request_id)
  and (select count(*) from public.game9k_funding_round_requests where admin_id=auth.uid() and created_at>clock_timestamp()-interval '24 hours') >= 20 then
  raise exception 'Round request limit reached';
 end if;
 insert into public.game9k_funding_round_requests(admin_id,request_id,payload)
 values(auth.uid(),p_request_id,v_payload) on conflict do nothing;
 v_inserted := found;
 if v_inserted then
  insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status)
  values(p_studio_name,p_game_title,p_version,p_description,p_status) returning id into v_id;
  update public.game9k_funding_round_requests set round_id=v_id where admin_id=auth.uid() and request_id=p_request_id;
  return v_id;
 end if;
 select * into v_existing from public.game9k_funding_round_requests where admin_id=auth.uid() and request_id=p_request_id for update;
 if not found then raise exception 'Request key conflict'; end if;
 if v_existing.round_id is null then raise exception 'Round no longer available'; end if;
 if v_existing.payload is distinct from v_payload then raise exception 'Request key conflict'; end if;
 return v_existing.round_id;
end $$;
revoke all on function public.game9k_create_funding_round_once(uuid,uuid,text,text,text,text,text) from public, anon;
grant execute on function public.game9k_create_funding_round_once(uuid,uuid,text,text,text,text,text) to authenticated;
