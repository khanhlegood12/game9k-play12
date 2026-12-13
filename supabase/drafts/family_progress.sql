-- Opt-in family progress prototype. No game iframe can prove completion here.
-- The public UI must remain gated until age/privacy and provider review is complete.
create table public.game9k_progress_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled_at timestamptz not null default now(),
  progress_epoch uuid not null default gen_random_uuid(),
  invitation_version uuid not null default gen_random_uuid(),
  nickname_revision uuid not null default gen_random_uuid(),
  -- Player-private dismiss ordering token; only the owner can read this profile.
  dismiss_version uuid not null default gen_random_uuid(),
  -- Parent-private ordering token for removing recommendations.
  removal_version uuid not null default gen_random_uuid(),
  -- Block explicit bidi formatting/marks and Unicode line/paragraph breaks;
  -- ordinary RTL characters remain allowed. This is not spoof protection.
  nickname text not null check (char_length(nickname) between 1 and 40 and nickname = btrim(nickname) and pg_catalog.btrim(nickname, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') <> '' and nickname !~ '[[:cntrl:]]' and translate(nickname,chr(1564) || chr(8206) || chr(8207) || chr(8232) || chr(8233) || chr(8234) || chr(8235) || chr(8236) || chr(8237) || chr(8238) || chr(8294) || chr(8295) || chr(8296) || chr(8297),'') = nickname),
  participation_points bigint not null default 0 check (participation_points >= 0)
);
-- Revocation marker and invitation issuance quota retained after opt-out until
-- account deletion. Quota metadata reveals that invitations were issued, but
-- stores no codes, recipients, game activity, nickname or family relationship.
-- Privacy and retention review is required before collection of real data.
create table public.game9k_progress_consent_versions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  consent_version uuid not null default gen_random_uuid(),
  invite_window_started_at timestamptz,
  invite_window_count integer not null default 0 check (invite_window_count between 0 and 10),
  check ((invite_window_started_at is null) = (invite_window_count = 0))
);
-- Partial index supports bounded cleanup without scanning unused markers.
create index game9k_invite_quota_expiry_idx on public.game9k_progress_consent_versions(invite_window_started_at,user_id) where invite_window_started_at is not null;
-- A trusted operator must synchronize this registry from the published catalog.
-- Clients cannot add games. A registry match is not proof of a real game start.
create table public.game9k_progress_catalog (
  game_id text primary key check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  active boolean not null default true
);
create table public.game9k_progress_catalog_state (
  singleton boolean primary key default true check (singleton),
  started_at timestamptz not null, commit_sha text not null
);
insert into public.game9k_progress_catalog_state(singleton,started_at,commit_sha) values (true, '-infinity', '');
create table public.game9k_play_starts (
  user_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  play_date date not null default (now() at time zone 'UTC')::date,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id, play_date)
);
create index game9k_play_starts_date_idx on public.game9k_play_starts(user_id, play_date desc);
-- Supports ordered retention batches without scanning every user.
create index game9k_play_starts_purge_idx on public.game9k_play_starts(play_date,user_id,game_id);
create table public.game9k_family_invites (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  creator_role text not null check (creator_role in ('parent','player')),
  code_hash text not null unique,
  nickname_version uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  used_at timestamptz
);
create index game9k_family_invites_expiry_idx on public.game9k_family_invites(expires_at,id);
create table public.game9k_family_links (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  player_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  -- Visible to link participants: changes can reveal player action timing.
  -- Privacy review required; this does not expose which game changed.
  suggestion_version uuid not null default gen_random_uuid(),
  activity_sharing_enabled boolean not null default true,
  activity_sharing_version uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  check (parent_id <> player_id), unique(parent_id, player_id)
);
create index game9k_family_links_player_idx on public.game9k_family_links(player_id);
-- One short-lived unlink confirmation snapshot per participant and link.
-- Private even from authenticated participants; only security-definer RPCs use it.
create table public.game9k_family_unlink_challenges (
  link_id uuid not null references public.game9k_family_links(id) on delete cascade,
  actor_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  challenge uuid not null default gen_random_uuid(),
  parent_invitation_version uuid not null,
  player_invitation_version uuid not null,
  expires_at timestamptz not null,
  primary key (link_id,actor_id)
);
create index game9k_family_unlink_challenges_expiry_idx on public.game9k_family_unlink_challenges(expires_at,link_id,actor_id);
create table public.game9k_family_recommendations (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.game9k_family_links(id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  presentation text not null check (presentation in ('direct','gentle')),
  created_at timestamptz not null default now(), unique(link_id, game_id)
);

-- The player can suppress a game across all family links, until they restore it
-- or turn progress off. This is not a dislike signal or gameplay telemetry.
create table public.game9k_family_suppressed_games (
  player_id uuid not null references public.game9k_progress_profiles(user_id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 80 and game_id ~ '^[a-zA-Z0-9_-]+$'),
  suppression_version uuid not null default gen_random_uuid(),
  primary key (player_id, game_id)
);

alter table public.game9k_progress_profiles enable row level security;
alter table public.game9k_progress_consent_versions enable row level security;
alter table public.game9k_progress_catalog enable row level security;
alter table public.game9k_progress_catalog_state enable row level security;
alter table public.game9k_play_starts enable row level security;
alter table public.game9k_family_invites enable row level security;
alter table public.game9k_family_links enable row level security;
alter table public.game9k_family_unlink_challenges enable row level security;
alter table public.game9k_family_recommendations enable row level security;
alter table public.game9k_family_suppressed_games enable row level security;
revoke all on public.game9k_progress_consent_versions, public.game9k_progress_profiles, public.game9k_progress_catalog, public.game9k_progress_catalog_state, public.game9k_play_starts, public.game9k_family_invites, public.game9k_family_links, public.game9k_family_unlink_challenges, public.game9k_family_recommendations, public.game9k_family_suppressed_games from public, anon, authenticated;
grant select on public.game9k_progress_catalog, public.game9k_progress_catalog_state to service_role;
grant select on public.game9k_progress_profiles, public.game9k_play_starts, public.game9k_family_links, public.game9k_family_recommendations, public.game9k_family_suppressed_games to authenticated;
create policy progress_own on public.game9k_progress_profiles for select to authenticated using (user_id = auth.uid());
create policy links_participant on public.game9k_family_links for select to authenticated using (parent_id = auth.uid() or player_id = auth.uid());
-- Parents must use the bounded activity RPC, not raw rows with precise timestamps.
create policy starts_owner_only on public.game9k_play_starts for select to authenticated using (
  play_date >= (now() at time zone 'UTC')::date - 90 and user_id = auth.uid()
);
create policy suppressed_own on public.game9k_family_suppressed_games for select to authenticated using (player_id=auth.uid());
create policy recommendations_participant on public.game9k_family_recommendations for select to authenticated using (
  exists (select 1 from public.game9k_family_links l where l.id = link_id and (l.parent_id = auth.uid() or l.player_id = auth.uid()))
);

-- Obtain the challenge and current epoch BEFORE the user confirms an action.
-- A challenge is an ordering marker, not identity verification or legal consent.
create function public.game9k_prepare_progress_consent(p_expected_user_id uuid)
returns table(consent_version uuid, progress_epoch uuid) language plpgsql security definer set search_path = '' as $$
declare v uuid; e uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 insert into public.game9k_progress_consent_versions(user_id) values(auth.uid()) on conflict do nothing;
 select c.consent_version into v from public.game9k_progress_consent_versions c where c.user_id=auth.uid() for update;
 select p.progress_epoch into e from public.game9k_progress_profiles p where p.user_id=auth.uid();
 return query select v,e;
end $$;
-- Reconciliation fence: serialize with consent mutations and invalidate their
-- previously issued versions, then return the state observed under that lock.
-- A timeout of this RPC is still ambiguous; repeating the fence is safe.
create function public.game9k_fence_progress_consent(p_expected_user_id uuid)
returns table(consent_version uuid, progress_epoch uuid) language plpgsql security definer set search_path = '' as $$
declare v uuid; e uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 insert into public.game9k_progress_consent_versions(user_id) values(auth.uid()) on conflict do nothing;
 update public.game9k_progress_consent_versions c set consent_version=gen_random_uuid() where c.user_id=auth.uid() returning c.consent_version into v;
 select p.progress_epoch into e from public.game9k_progress_profiles p where p.user_id=auth.uid();
 return query select v,e;
end $$;
-- Reject names made solely of ECMAScript whitespace even for direct RPC callers.
-- Keep btrim's existing ASCII-only storage semantics; other whitespace around
-- visible text is preserved. This is not Unicode spoof detection.
-- The nickname is self-chosen, not verified identity or proof of guardianship.
create function public.game9k_enable_progress(p_confirm_13_plus boolean, p_nickname text, p_expected_user_id uuid, p_consent_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare current_version uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 if p_confirm_13_plus is distinct from true then raise exception 'Age confirmation required'; end if;
 if p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 40 or pg_catalog.btrim(p_nickname, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') = '' or p_nickname ~ '[[:cntrl:]]' or translate(p_nickname,chr(1564) || chr(8206) || chr(8207) || chr(8232) || chr(8233) || chr(8234) || chr(8235) || chr(8236) || chr(8237) || chr(8238) || chr(8294) || chr(8295) || chr(8296) || chr(8297),'') <> p_nickname then raise exception 'Invalid nickname'; end if;
 select c.consent_version into current_version from public.game9k_progress_consent_versions c where c.user_id=auth.uid() for update;
 if not found or p_consent_version is null or current_version <> p_consent_version then raise exception 'Consent changed'; end if;
 if exists(select 1 from public.game9k_progress_profiles where user_id=auth.uid()) then raise exception 'Progress already enabled'; end if;
 insert into public.game9k_progress_profiles(user_id,nickname) values(auth.uid(),btrim(p_nickname));
 update public.game9k_progress_consent_versions set consent_version=gen_random_uuid() where user_id=auth.uid();
end $$;
create function public.game9k_set_progress_nickname(p_nickname text, p_expected_user_id uuid, p_progress_epoch uuid, p_nickname_revision uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 if p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 40 or pg_catalog.btrim(p_nickname, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') = '' or p_nickname ~ '[[:cntrl:]]' or translate(p_nickname,chr(1564) || chr(8206) || chr(8207) || chr(8232) || chr(8233) || chr(8234) || chr(8235) || chr(8236) || chr(8237) || chr(8238) || chr(8294) || chr(8295) || chr(8296) || chr(8297),'') <> p_nickname then raise exception 'Invalid nickname'; end if;
 update public.game9k_progress_profiles set nickname=btrim(p_nickname), nickname_revision=gen_random_uuid() where user_id=auth.uid() and progress_epoch=p_progress_epoch and nickname_revision=p_nickname_revision;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 update public.game9k_family_invites set nickname_version=gen_random_uuid() where creator_id=auth.uid() and used_at is null;
end $$;
-- Reconcile an ambiguous nickname update. The fence changes only the owner's
-- edit revision, not the displayed nickname or invitation preview versions.
-- It invalidates any outstanding edit based on an older captured revision.
create function public.game9k_fence_progress_nickname(p_expected_user_id uuid, p_progress_epoch uuid)
returns table(nickname text, nickname_revision uuid) language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 return query update public.game9k_progress_profiles p set nickname_revision=gen_random_uuid()
 where p.user_id=auth.uid() and p.progress_epoch=p_progress_epoch returning p.nickname,p.nickname_revision;
 if not found then raise exception 'Progress not enabled or changed'; end if;
end $$;
-- Both operations acquire the marker before the profile row. A successful
-- opt-out rotates the marker even if progress was already off, invalidating
-- previously confirmed enables. The boolean says whether a profile was removed.
create function public.game9k_disable_progress(p_expected_user_id uuid, p_progress_epoch uuid, p_consent_version uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare current_epoch uuid; current_version uuid; had_profile boolean;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from auth.uid() then raise exception 'Account changed'; end if;
 select c.consent_version into current_version from public.game9k_progress_consent_versions c where c.user_id=auth.uid() for update;
 if not found or p_consent_version is null or current_version <> p_consent_version then raise exception 'Consent changed'; end if;
 select progress_epoch into current_epoch from public.game9k_progress_profiles where user_id=auth.uid() for update;
 had_profile := found;
 if (had_profile and (p_progress_epoch is null or current_epoch <> p_progress_epoch)) or (not had_profile and p_progress_epoch is not null) then raise exception 'Progress changed'; end if;
 if had_profile then
  delete from public.game9k_family_links where parent_id=auth.uid() or player_id=auth.uid();
  delete from public.game9k_family_invites where creator_id=auth.uid();
  delete from public.game9k_play_starts where user_id=auth.uid();
  delete from public.game9k_progress_profiles where user_id=auth.uid();
 end if;
 update public.game9k_progress_consent_versions set consent_version=gen_random_uuid() where user_id=auth.uid();
 return had_profile;
end $$;
-- Participation points are unverified. At most one event per game/day and ten
-- games/day, serialized by a profile-row lock. The aggregate survives history pruning.
create function public.game9k_record_play_start(p_game_id text, p_progress_epoch uuid, p_expected_user_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date; wrote integer;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if p_expected_user_id is distinct from uid then raise exception 'Account changed'; end if;
 if p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid game'; end if;
 -- An opt-out and later opt-in creates a new epoch. Old queued requests must
 -- not record activity against the new opt-in. Epoch is not a secret.
 perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Unknown game'; end if;
 -- Compute the day after waiting for locks; transaction start may be before midnight.
 today := (clock_timestamp() at time zone 'UTC')::date;
 if (select count(*) from public.game9k_play_starts where user_id=uid and play_date=today) >= 10 then return false; end if;
 insert into public.game9k_play_starts(user_id,game_id,play_date) values(uid,p_game_id,today) on conflict do nothing;
 get diagnostics wrote = row_count;
 if wrote > 0 then update public.game9k_progress_profiles set participation_points=participation_points + 1 where user_id=uid; end if;
 return wrote > 0;
end $$;
create function public.game9k_create_family_invite(p_role text, p_confirm_sharing boolean, p_expected_user_id uuid, p_progress_epoch uuid, p_invitation_version uuid) returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); code text; issued_at timestamptz; window_start timestamptz; window_count integer;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_role is null or p_role not in ('parent','player') or p_confirm_sharing is distinct from true then raise exception 'Invalid request'; end if;
 -- Match opt-out's marker-then-profile lock order; quota survives opt-out.
 select invite_window_started_at,invite_window_count into window_start,window_count
 from public.game9k_progress_consent_versions where user_id=uid for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 if p_invitation_version is null or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and invitation_version=p_invitation_version) then raise exception 'Invitations changed'; end if;
 issued_at := clock_timestamp();
 delete from public.game9k_family_invites where creator_id=uid and (expires_at <= issued_at or used_at is not null);
 if (select count(*) from public.game9k_family_invites where creator_id=uid and used_at is null and expires_at > issued_at) >= 5 then raise exception 'Too many invitations'; end if;
 -- Fixed one-hour window from first issuance; failed transactions consume no quota.
 if window_start is null or issued_at >= window_start + interval '1 hour' then
  window_start := issued_at; window_count := 0;
 end if;
 if window_count >= 10 then raise exception 'Invitation issuance limit'; end if;
 update public.game9k_progress_consent_versions set invite_window_started_at=window_start, invite_window_count=window_count+1 where user_id=uid;
 code := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
 insert into public.game9k_family_invites(creator_id, creator_role, code_hash, created_at, expires_at) values (uid,p_role,encode(sha256(convert_to(code,'UTF8')),'hex'),issued_at,issued_at + interval '24 hours');
 update public.game9k_progress_profiles set invitation_version=gen_random_uuid() where user_id=uid;
 return code;
end $$;
-- A bearer code permits preview of only the creator's self-chosen nickname,
-- declared role and expiry. It is not proof of identity or guardianship.
create function public.game9k_preview_family_invite(p_code text, p_expected_user_id uuid, p_progress_epoch uuid, p_invitation_version uuid)
returns table(creator_nickname text, creator_role text, expires_at timestamptz, creator_nickname_version uuid)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null or p_invitation_version is null or p_code is null or p_code !~ '^[a-f0-9]{64}$' then raise exception 'Invalid invitation'; end if;
 return query select p.nickname, i.creator_role, i.expires_at, i.nickname_version
 from public.game9k_family_invites i join public.game9k_progress_profiles p on p.user_id=i.creator_id
 where i.code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex')
   and i.used_at is null and i.expires_at > clock_timestamp() and i.creator_id <> auth.uid()
   and exists (select 1 from public.game9k_progress_profiles recipient where recipient.user_id=auth.uid() and recipient.progress_epoch=p_progress_epoch and recipient.invitation_version=p_invitation_version);
 if not found then raise exception 'Invalid invitation'; end if;
end $$;
-- The UI must display the preview and obtain explicit consent before calling.
-- Expected role, nickname and nickname version bind acceptance to the preview.
create function public.game9k_accept_family_invite(p_code text, p_expected_role text, p_expected_nickname text, p_confirm_sharing boolean, p_expected_user_id uuid, p_progress_epoch uuid, p_expected_nickname_version uuid, p_recipient_invitation_version uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inv public.game9k_family_invites%rowtype; link uuid; creator uuid; current_nickname text; locked integer;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_expected_nickname_version is null or p_recipient_invitation_version is null or p_code is null or p_code !~ '^[a-f0-9]{64}$' or p_expected_role is null or p_expected_nickname is null or p_confirm_sharing is distinct from true then raise exception 'Invalid invitation'; end if;
 select creator_id into creator from public.game9k_family_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex');
 if creator is null or creator=uid then raise exception 'Invalid invitation'; end if;
 -- Consistent profile lock ordering prevents deadlocks with unlink/cancellation.
 perform 1 from public.game9k_progress_profiles where user_id in (uid, creator) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch and invitation_version=p_recipient_invitation_version) then raise exception 'Invalid invitation'; end if;
 select * into inv from public.game9k_family_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex') for update;
 select nickname into current_nickname from public.game9k_progress_profiles where user_id=creator;
 if inv.id is null or inv.creator_id <> creator or inv.used_at is not null or inv.expires_at <= clock_timestamp() or inv.creator_role <> p_expected_role or current_nickname <> p_expected_nickname or inv.nickname_version <> p_expected_nickname_version then raise exception 'Invalid invitation'; end if;
 insert into public.game9k_family_links(parent_id,player_id)
 values (case when inv.creator_role='parent' then creator else uid end, case when inv.creator_role='player' then creator else uid end)
 on conflict(parent_id,player_id) do update set parent_id=excluded.parent_id returning id into link;
 update public.game9k_family_invites set used_at=clock_timestamp() where id=inv.id;
 -- Acceptance changes one invitation and may reaffirm an existing link.
 update public.game9k_progress_profiles set invitation_version=gen_random_uuid() where user_id in (creator,uid);
 return link;
end $$;
-- Reveal only the other participant's self-chosen nickname and declared role.
create function public.game9k_family_counterpart(p_link_id uuid)
returns table(nickname text, role text) language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 return query select p.nickname, case when l.parent_id=auth.uid() then 'player'::text else 'parent'::text end
 from public.game9k_family_links l join public.game9k_progress_profiles p
 on p.user_id=case when l.parent_id=auth.uid() then l.player_id else l.parent_id end
 where l.id=p_link_id and (l.parent_id=auth.uid() or l.player_id=auth.uid());
 if not found then raise exception 'Link unavailable'; end if;
end $$;
-- Participants can see the player's aggregate but not unrelated profiles.
create function public.game9k_family_score(p_link_id uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select p.participation_points into total from public.game9k_family_links l
 join public.game9k_progress_profiles p on p.user_id=l.player_id
 where l.id=p_link_id and (l.player_id=auth.uid() or (l.parent_id=auth.uid() and l.activity_sharing_enabled));
 if not found then raise exception 'Link unavailable'; end if;
 return total;
end $$;
-- One point-in-time parent view. Return at most eight recent UTC-date starts,
-- without URLs, account IDs, precise timestamps, completion claims or names.
-- The captured sharing version rejects delayed reads after pause/resume.
create function public.game9k_read_family_activity(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid, p_sharing_version uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb; uid uuid := auth.uid();
begin
 if uid is null or p_link_id is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_sharing_version is null then raise exception 'Activity unavailable'; end if;
 select jsonb_build_object(
   'participation_points',player.participation_points::text,
   'starts',coalesce((select jsonb_agg(jsonb_build_object('game_id',r.game_id,'play_date',r.play_date) order by r.play_date desc,r.game_id)
     from (select s.game_id,s.play_date from public.game9k_play_starts s
       where s.user_id=l.player_id and s.play_date >= (now() at time zone 'UTC')::date - 90
       order by s.play_date desc,s.game_id limit 8) r),'[]'::jsonb)
 ) into result
 from public.game9k_family_links l
 join public.game9k_progress_profiles player on player.user_id=l.player_id
 join public.game9k_progress_profiles parent on parent.user_id=l.parent_id
 where l.id=p_link_id and l.parent_id=uid and parent.progress_epoch=p_progress_epoch
   and l.activity_sharing_enabled and l.activity_sharing_version=p_sharing_version;
 if not found then raise exception 'Activity unavailable'; end if;
 return result;
end $$;
-- Only the player can change visibility of their own starts and aggregate for
-- a particular parent. Links and recommendations remain intact. A captured
-- version prevents an old enable from undoing a later pause.
create function public.game9k_set_family_activity_sharing(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid, p_sharing_version uuid, p_enabled boolean) returns void language plpgsql security definer set search_path = '' as $$
declare parent uuid; uid uuid := auth.uid(); locked integer;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_sharing_version is null or p_enabled is null then raise exception 'Invalid request'; end if;
 select parent_id into parent from public.game9k_family_links where id=p_link_id and player_id=uid;
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (parent,uid) order by user_id for update;
 get diagnostics locked = row_count;
 if locked<>2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 update public.game9k_family_links set activity_sharing_enabled=p_enabled,activity_sharing_version=gen_random_uuid()
 where id=p_link_id and parent_id=parent and player_id=uid and activity_sharing_version=p_sharing_version;
 if not found then raise exception 'Sharing changed or link unavailable'; end if;
end $$;
-- A fence invalidates this link's older changes before observing its state.
-- It cannot retract data already read by the parent or prevent later changes.
create function public.game9k_fence_family_activity_sharing(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare parent uuid; uid uuid := auth.uid(); locked integer; enabled boolean;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 select parent_id into parent from public.game9k_family_links where id=p_link_id and player_id=uid;
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (parent,uid) order by user_id for update;
 get diagnostics locked = row_count;
 if locked<>2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 update public.game9k_family_links set activity_sharing_version=gen_random_uuid() where id=p_link_id and parent_id=parent and player_id=uid returning activity_sharing_enabled into enabled;
 if not found then raise exception 'Link unavailable'; end if;
 return enabled;
end $$;
-- The creator can invalidate all of their pending invitations at any time.
create function public.game9k_cancel_family_invites(p_expected_user_id uuid, p_progress_epoch uuid, p_invitation_version uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null or p_invitation_version is null then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 if not exists(select 1 from public.game9k_progress_profiles where user_id=auth.uid() and invitation_version=p_invitation_version) then raise exception 'Invitations changed'; end if;
 delete from public.game9k_family_invites where creator_id=auth.uid() and used_at is null;
 update public.game9k_progress_profiles set invitation_version=gen_random_uuid() where user_id=auth.uid();
end $$;
-- Fence uncertain invitation creation/cancellation for the current opt-in.
-- Returns only a point-in-time count; bearer codes cannot be recovered here.
create function public.game9k_fence_family_invites(p_expected_user_id uuid, p_progress_epoch uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare pending_count integer; uid uuid := auth.uid();
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 update public.game9k_progress_profiles set invitation_version=gen_random_uuid() where user_id=uid and progress_epoch=p_progress_epoch;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 select count(*) into pending_count from public.game9k_family_invites where creator_id=uid and used_at is null and expires_at>clock_timestamp();
 return pending_count;
end $$;
-- Capture a private snapshot BEFORE showing the full unlink confirmation.
-- A new preparation replaces this actor's prior challenge; no counterpart
-- invitation version, invitation count or bearer code is returned.
create function public.game9k_prepare_unlink_family(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare parent uuid; player uuid; locked integer; pv uuid; cv uuid; token uuid := gen_random_uuid();
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 select parent_id,player_id into parent,player from public.game9k_family_links where id=p_link_id and (parent_id=auth.uid() or player_id=auth.uid());
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (parent,player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_family_links where id=p_link_id and parent_id=parent and player_id=player for update;
 if not found then raise exception 'Link unavailable'; end if;
 select invitation_version into pv from public.game9k_progress_profiles where user_id=parent;
 select invitation_version into cv from public.game9k_progress_profiles where user_id=player;
 insert into public.game9k_family_unlink_challenges(link_id,actor_id,challenge,parent_invitation_version,player_invitation_version,expires_at)
 values(p_link_id,auth.uid(),token,pv,cv,clock_timestamp()+interval '10 minutes')
 on conflict(link_id,actor_id) do update set challenge=excluded.challenge,parent_invitation_version=excluded.parent_invitation_version,player_invitation_version=excluded.player_invitation_version,expires_at=excluded.expires_at;
 return token;
end $$;
create function public.game9k_unlink_family(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid, p_challenge uuid) returns void language plpgsql security definer set search_path = '' as $$
declare parent uuid; player uuid; locked integer;
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null or p_challenge is null then raise exception 'Invalid request'; end if;
 select parent_id, player_id into parent, player from public.game9k_family_links where id=p_link_id and (parent_id=auth.uid() or player_id=auth.uid());
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (parent, player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 if not exists(select 1 from public.game9k_family_unlink_challenges c
   join public.game9k_progress_profiles p on p.user_id=parent and p.invitation_version=c.parent_invitation_version
   join public.game9k_progress_profiles q on q.user_id=player and q.invitation_version=c.player_invitation_version
   where c.link_id=p_link_id and c.actor_id=auth.uid() and c.challenge=p_challenge and c.expires_at>clock_timestamp()) then raise exception 'Link changed or confirmation expired'; end if;
 delete from public.game9k_family_links where id=p_link_id and parent_id=parent and player_id=player;
 if not found then raise exception 'Link unavailable'; end if;
 -- Invalidate outstanding bearer codes for both participants after unlinking.
 delete from public.game9k_family_invites where creator_id in (parent, player) and used_at is null;
 update public.game9k_progress_profiles set invitation_version=gen_random_uuid() where user_id in (parent, player);
end $$;
-- Resolve an uncertain unlink for this account and exact link ID. If still
-- linked, invalidate this actor's pending confirmation under the same profile
-- locks used by unlink. A false result means unavailable to this account, not
-- proof which action removed it. A later relink uses a fresh link ID.
create function public.game9k_fence_unlink_family(p_link_id uuid, p_expected_user_id uuid, p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare parent uuid; player uuid; locked integer;
begin
 if auth.uid() is null or p_link_id is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 select parent_id,player_id into parent,player from public.game9k_family_links where id=p_link_id and (parent_id=auth.uid() or player_id=auth.uid());
 if not found then
  perform 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch for update;
  if not found then raise exception 'Progress not enabled or changed'; end if;
  return false;
 end if;
 perform 1 from public.game9k_progress_profiles where user_id in (parent,player) order by user_id for update;
 get diagnostics locked = row_count;
 if not exists(select 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch) then raise exception 'Progress not enabled or changed'; end if;
 perform 1 from public.game9k_family_links where id=p_link_id and parent_id=parent and player_id=player for update;
 if not found then return false; end if;
 if locked <> 2 then raise exception 'Link unavailable'; end if;
 delete from public.game9k_family_unlink_challenges where link_id=p_link_id and actor_id=auth.uid();
 return true;
end $$;
-- Take participant profile locks in user-ID order, matching unlink/accept.
-- Callers must capture account/epoch and the link version before confirming.
-- A dismissal or restore invalidates old suggestions across all player links.
create function public.game9k_recommend_game(p_link_id uuid,p_game_id text,p_presentation text,p_expected_user_id uuid,p_progress_epoch uuid,p_suggestion_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare player uuid; uid uuid := auth.uid(); locked integer;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_suggestion_version is null or p_presentation is null or p_presentation not in ('direct','gentle') or p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid request'; end if;
 select player_id into player from public.game9k_family_links where id=p_link_id and parent_id=uid;
 if not found then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Link unavailable'; end if;
 perform 1 from public.game9k_family_links where id=p_link_id and parent_id=uid and player_id=player and suggestion_version=p_suggestion_version for update;
 if not found then raise exception 'Suggestion unavailable'; end if;
 perform 1 from public.game9k_progress_catalog where game_id=p_game_id and active for share;
 if not found then raise exception 'Suggestion unavailable'; end if;
 if exists(select 1 from public.game9k_family_suppressed_games where player_id=player and game_id=p_game_id) then raise exception 'Suggestion unavailable'; end if;
 -- Repeating a pending suggestion is a no-op, not a way to bump its timestamp.
 if exists(select 1 from public.game9k_family_recommendations where link_id=p_link_id and game_id=p_game_id) then return; end if;
 if (select count(*) from public.game9k_family_recommendations where link_id=p_link_id) >= 20 then raise exception 'Suggestion limit reached'; end if;
 insert into public.game9k_family_recommendations(link_id,game_id,presentation) values(p_link_id,p_game_id,p_presentation);
end $$;
-- Fence an uncertain parent recommendation without revealing which request won.
-- This invalidates every previously captured suggestion version for this link.
create function public.game9k_fence_family_suggestions(p_link_id uuid,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare player uuid; uid uuid := auth.uid(); locked integer;
begin
 if uid is null or p_link_id is null or p_expected_user_id is distinct from uid or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 select player_id into player from public.game9k_family_links where id=p_link_id and parent_id=uid;
 if not found then
  perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch for update;
  if not found then raise exception 'Progress not enabled or changed'; end if;
  return false;
 end if;
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch) then raise exception 'Progress not enabled or changed'; end if;
 update public.game9k_family_links set suggestion_version=gen_random_uuid() where id=p_link_id and parent_id=uid and player_id=player;
 if not found then return false; end if;
 if locked <> 2 then raise exception 'Link unavailable'; end if;
 return true;
end $$;
-- A player dismissing a suggestion also blocks that game from all connected
-- parents and removes existing suggestions for that game across their links.
create function public.game9k_dismiss_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_dismiss_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare game text; uid uuid := auth.uid();
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_dismiss_version is null then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch and dismiss_version=p_dismiss_version for update;
 if not found then raise exception 'Recommendation unavailable'; end if;
 select r.game_id into game from public.game9k_family_recommendations r
 join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.player_id=uid;
 if not found then raise exception 'Recommendation unavailable'; end if;
 insert into public.game9k_family_suppressed_games(player_id,game_id) values(uid,game) on conflict do nothing;
 delete from public.game9k_family_recommendations r using public.game9k_family_links l
 where r.link_id=l.id and l.player_id=uid and r.game_id=game;
 update public.game9k_family_links set suggestion_version=gen_random_uuid() where player_id=uid;
 update public.game9k_progress_profiles set dismiss_version=gen_random_uuid() where user_id=uid;
end $$;
-- Invalidates all earlier dismissal confirmations belonging to this player.
-- The return is a point-in-time visibility check, not proof of what happened.
create function public.game9k_fence_dismiss_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_id is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 update public.game9k_progress_profiles set dismiss_version=gen_random_uuid() where user_id=auth.uid() and progress_epoch=p_progress_epoch;
 if not found then raise exception 'Recommendation unavailable'; end if;
 return exists(select 1 from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.player_id=auth.uid());
end $$;
-- Restore only the exact suppression shown at confirmation. A later dismissal
-- creates a new version and cannot be undone by a delayed older restore.
create function public.game9k_restore_suppressed_game(p_game_id text,p_expected_user_id uuid,p_progress_epoch uuid,p_suppression_version uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null or p_suppression_version is null then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 delete from public.game9k_family_suppressed_games where player_id=auth.uid() and game_id=p_game_id and suppression_version=p_suppression_version;
 if not found then raise exception 'Game unavailable'; end if;
 update public.game9k_family_links set suggestion_version=gen_random_uuid() where player_id=auth.uid();
end $$;
-- Fence a possibly delayed restore of one player's suppressed game. This does
-- not change suppression itself or claim to identify a prior request's outcome.
create function public.game9k_fence_suppressed_game(p_game_id text,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null or p_game_id is null or char_length(p_game_id) not between 1 and 80 or p_game_id !~ '^[a-zA-Z0-9_-]+$' then raise exception 'Invalid request'; end if;
 perform 1 from public.game9k_progress_profiles where user_id=auth.uid() and progress_epoch=p_progress_epoch for update;
 if not found then raise exception 'Progress not enabled or changed'; end if;
 update public.game9k_family_suppressed_games set suppression_version=gen_random_uuid() where player_id=auth.uid() and game_id=p_game_id;
 return found;
end $$;
create function public.game9k_remove_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid,p_removal_version uuid) returns void language plpgsql security definer set search_path = '' as $$
declare player uuid; uid uuid := auth.uid(); locked integer;
begin
 if uid is null or p_expected_user_id is distinct from uid or p_progress_epoch is null or p_removal_version is null then raise exception 'Invalid request'; end if;
 select l.player_id into player from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.parent_id=uid;
 if not found then raise exception 'Recommendation unavailable'; end if;
 perform 1 from public.game9k_progress_profiles where user_id in (uid,player) order by user_id for update;
 get diagnostics locked = row_count;
 if locked <> 2 or not exists(select 1 from public.game9k_progress_profiles where user_id=uid and progress_epoch=p_progress_epoch and removal_version=p_removal_version) then raise exception 'Recommendation unavailable'; end if;
 delete from public.game9k_family_recommendations r using public.game9k_family_links l where r.id=p_id and r.link_id=l.id and l.parent_id=uid and l.player_id=player;
 if not found then raise exception 'Recommendation unavailable'; end if;
 update public.game9k_progress_profiles set removal_version=gen_random_uuid() where user_id=uid;
end $$;
-- Invalidate this parent's earlier removal confirmations; the observation
-- cannot establish why a particular recommendation is absent.
create function public.game9k_fence_remove_recommendation(p_id uuid,p_expected_user_id uuid,p_progress_epoch uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or p_id is null or p_expected_user_id is distinct from auth.uid() or p_progress_epoch is null then raise exception 'Invalid request'; end if;
 update public.game9k_progress_profiles set removal_version=gen_random_uuid() where user_id=auth.uid() and progress_epoch=p_progress_epoch;
 if not found then raise exception 'Recommendation unavailable'; end if;
 return exists(select 1 from public.game9k_family_recommendations r join public.game9k_family_links l on l.id=r.link_id where r.id=p_id and l.parent_id=auth.uid());
end $$;
-- Atomic registry replacement; only a trusted caller may submit a snapshot.
-- started_at is captured before fetching the canonical production snapshot.
-- This prevents a slower, older observation from replacing a newer one.
-- The caller still MUST independently prove that the snapshot is production.
create function public.game9k_sync_progress_catalog(p_keys jsonb, p_commit_sha text, p_started_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare previous timestamptz; n integer;
begin
 if p_keys is null or jsonb_typeof(p_keys) <> 'array' then raise exception 'Invalid catalog'; end if;
 n := jsonb_array_length(p_keys);
 if n < 1 or n > 10000 or p_commit_sha is null or p_commit_sha !~ '^[0-9a-f]{40}$' or p_started_at is null or p_started_at > clock_timestamp() + interval '5 seconds' then raise exception 'Invalid catalog'; end if;
 if exists(select 1 from jsonb_array_elements(p_keys) v where jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^[0-9a-f]{64}$') then raise exception 'Invalid game key'; end if;
 if (select count(distinct v #>> '{}') from jsonb_array_elements(p_keys) v) <> n then raise exception 'Duplicate game key'; end if;
 select started_at into previous from public.game9k_progress_catalog_state where singleton for update;
 if p_started_at <= previous then return false; end if;
 insert into public.game9k_progress_catalog(game_id,active)
 select v #>> '{}', true from jsonb_array_elements(p_keys) v
 on conflict(game_id) do update set active=true where not game9k_progress_catalog.active;
 update public.game9k_progress_catalog set active=false where active and not (p_keys ? game_id);
 update public.game9k_progress_catalog_state set started_at=p_started_at,commit_sha=p_commit_sha where singleton;
 return true;
end $$;
revoke all on function public.game9k_sync_progress_catalog(jsonb,text,timestamptz) from public, anon, authenticated;
grant execute on function public.game9k_sync_progress_catalog(jsonb,text,timestamptz) to service_role;
-- Separate service-only cleanup is required to remove expired bearer hashes.
create function public.game9k_purge_expired_family_invites() returns bigint language plpgsql security definer set search_path = '' as $$
declare removed bigint;
begin
 delete from public.game9k_family_invites where expires_at <= clock_timestamp();
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_expired_family_invites() from public, anon, authenticated;
grant execute on function public.game9k_purge_expired_family_invites() to service_role;
-- Small batches for a future trusted scheduler. Expiry is checked against a
-- server timestamp captured once; zero can mean eligible rows are locked.
create function public.game9k_purge_expired_family_invites_batch(p_limit integer) returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer; cutoff timestamptz := clock_timestamp();
begin
 if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Invalid purge request'; end if;
 with picked as (
  select id from public.game9k_family_invites where expires_at <= cutoff
  order by expires_at,id limit p_limit for update skip locked
 )
 delete from public.game9k_family_invites i using picked p where i.id=p.id;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_expired_family_invites_batch(integer) from public, anon, authenticated;
grant execute on function public.game9k_purge_expired_family_invites_batch(integer) to service_role;
-- Scheduler must invoke this service-only function; it never removes recent
-- activity. The aggregate score remains until the owner disables progress.
create function public.game9k_purge_old_play_starts(p_before date) returns bigint language plpgsql security definer set search_path = '' as $$
declare removed bigint;
begin
 if p_before is null or p_before > (now() at time zone 'UTC')::date - 90 then raise exception 'Invalid cutoff'; end if;
 delete from public.game9k_play_starts where play_date < p_before;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_old_play_starts(date) from public, anon, authenticated;
grant execute on function public.game9k_purge_old_play_starts(date) to service_role;
-- Bounded alternative for a future trusted retention job. A zero count may
-- mean rows were locked by another transaction; it does NOT prove completion.
create function public.game9k_purge_old_play_starts_batch(p_before date,p_limit integer) returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
 if p_before is null or p_before > (clock_timestamp() at time zone 'UTC')::date - 90 or p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Invalid purge request'; end if;
 with picked as (
  select user_id,game_id,play_date from public.game9k_play_starts
  where play_date < p_before order by play_date,user_id,game_id
  limit p_limit for update skip locked
 )
 delete from public.game9k_play_starts s using picked p
 where s.user_id=p.user_id and s.game_id=p.game_id and s.play_date=p.play_date;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_old_play_starts_batch(date,integer) from public, anon, authenticated;
grant execute on function public.game9k_purge_old_play_starts_batch(date,integer) to service_role;
-- Clear expired issuance metadata, never the consent marker or a live window.
-- The marker row is locked just as issuance locks it; zero can mean locked rows.
create function public.game9k_clear_expired_invite_quotas_batch(p_limit integer) returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer; cutoff timestamptz := clock_timestamp() - interval '1 hour';
begin
 if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Invalid purge request'; end if;
 with picked as (
  select user_id from public.game9k_progress_consent_versions
  where invite_window_started_at <= cutoff
  order by invite_window_started_at,user_id limit p_limit for update skip locked
 )
 update public.game9k_progress_consent_versions c set invite_window_started_at=null,invite_window_count=0
 from picked p where c.user_id=p.user_id;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_clear_expired_invite_quotas_batch(integer) from public, anon, authenticated;
grant execute on function public.game9k_clear_expired_invite_quotas_batch(integer) to service_role;
-- An aggregate point-in-time backlog indicator for a trusted operator only.
-- LIMIT bounds visible counts, not execution time. No rows are locked; an
-- in-flight deletion, later commit or insertion can make results stale.
create function public.game9k_retention_backlog() returns jsonb language plpgsql security definer set search_path = '' as $$
declare observed timestamptz := clock_timestamp(); history_count integer; invite_count integer; challenge_count integer; quota_count integer;
begin
 select (select count(*) from (select 1 from public.game9k_play_starts where play_date < (observed at time zone 'UTC')::date - 90 limit 1001) h),
        (select count(*) from (select 1 from public.game9k_family_invites where expires_at <= observed limit 1001) i),
        (select count(*) from (select 1 from public.game9k_family_unlink_challenges where expires_at <= observed limit 1001) c),
        (select count(*) from (select 1 from public.game9k_progress_consent_versions where invite_window_started_at <= observed - interval '1 hour' limit 1001) q)
 into history_count,invite_count,challenge_count,quota_count;
 return jsonb_build_object('cutoff_at',to_char(observed at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'history_before',((observed at time zone 'UTC')::date - 90)::text,
   'history_at_least',least(history_count,1000),'history_capped',history_count>1000,
   'invitations_at_least',least(invite_count,1000),'invitations_capped',invite_count>1000,
   'unlink_challenges_at_least',least(challenge_count,1000),'unlink_challenges_capped',challenge_count>1000,
   'invite_quotas_at_least',least(quota_count,1000),'invite_quotas_capped',quota_count>1000);
end $$;
revoke all on function public.game9k_retention_backlog() from public, anon, authenticated;
grant execute on function public.game9k_retention_backlog() to service_role;
-- Legacy unbounded service-only cleanup; not recommended for scheduling.
create function public.game9k_purge_expired_unlink_challenges() returns bigint language plpgsql security definer set search_path = '' as $$
declare removed bigint;
begin
 delete from public.game9k_family_unlink_challenges where expires_at <= clock_timestamp();
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_expired_unlink_challenges() from public, anon, authenticated;
grant execute on function public.game9k_purge_expired_unlink_challenges() to service_role;
-- Bounded alternative; zero may mean eligible rows are currently locked.
create function public.game9k_purge_expired_unlink_challenges_batch(p_limit integer) returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer; cutoff timestamptz := clock_timestamp();
begin
 if p_limit is null or p_limit < 1 or p_limit > 1000 then raise exception 'Invalid purge request'; end if;
 with picked as (
  select link_id,actor_id from public.game9k_family_unlink_challenges
  where expires_at <= cutoff order by expires_at,link_id,actor_id limit p_limit for update skip locked
 )
 delete from public.game9k_family_unlink_challenges c using picked p
 where c.link_id=p.link_id and c.actor_id=p.actor_id;
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.game9k_purge_expired_unlink_challenges_batch(integer) from public, anon, authenticated;
grant execute on function public.game9k_purge_expired_unlink_challenges_batch(integer) to service_role;
revoke all on function public.game9k_prepare_progress_consent(uuid), public.game9k_fence_progress_consent(uuid), public.game9k_enable_progress(boolean,text,uuid,uuid), public.game9k_set_progress_nickname(text,uuid,uuid,uuid), public.game9k_fence_progress_nickname(uuid,uuid), public.game9k_disable_progress(uuid,uuid,uuid), public.game9k_record_play_start(text,uuid,uuid), public.game9k_create_family_invite(text,boolean,uuid,uuid,uuid), public.game9k_accept_family_invite(text,text,text,boolean,uuid,uuid,uuid,uuid), public.game9k_preview_family_invite(text,uuid,uuid,uuid), public.game9k_family_counterpart(uuid), public.game9k_family_score(uuid), public.game9k_read_family_activity(uuid,uuid,uuid,uuid), public.game9k_set_family_activity_sharing(uuid,uuid,uuid,uuid,boolean), public.game9k_fence_family_activity_sharing(uuid,uuid,uuid), public.game9k_cancel_family_invites(uuid,uuid,uuid), public.game9k_fence_family_invites(uuid,uuid), public.game9k_prepare_unlink_family(uuid,uuid,uuid), public.game9k_unlink_family(uuid,uuid,uuid,uuid), public.game9k_fence_unlink_family(uuid,uuid,uuid), public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid), public.game9k_fence_family_suggestions(uuid,uuid,uuid), public.game9k_dismiss_recommendation(uuid,uuid,uuid,uuid), public.game9k_fence_dismiss_recommendation(uuid,uuid,uuid), public.game9k_restore_suppressed_game(text,uuid,uuid,uuid), public.game9k_fence_suppressed_game(text,uuid,uuid), public.game9k_remove_recommendation(uuid,uuid,uuid,uuid), public.game9k_fence_remove_recommendation(uuid,uuid,uuid) from public, anon;
grant execute on function public.game9k_prepare_progress_consent(uuid), public.game9k_fence_progress_consent(uuid), public.game9k_enable_progress(boolean,text,uuid,uuid), public.game9k_set_progress_nickname(text,uuid,uuid,uuid), public.game9k_fence_progress_nickname(uuid,uuid), public.game9k_disable_progress(uuid,uuid,uuid), public.game9k_record_play_start(text,uuid,uuid), public.game9k_create_family_invite(text,boolean,uuid,uuid,uuid), public.game9k_accept_family_invite(text,text,text,boolean,uuid,uuid,uuid,uuid), public.game9k_preview_family_invite(text,uuid,uuid,uuid), public.game9k_family_counterpart(uuid), public.game9k_family_score(uuid), public.game9k_read_family_activity(uuid,uuid,uuid,uuid), public.game9k_set_family_activity_sharing(uuid,uuid,uuid,uuid,boolean), public.game9k_fence_family_activity_sharing(uuid,uuid,uuid), public.game9k_cancel_family_invites(uuid,uuid,uuid), public.game9k_fence_family_invites(uuid,uuid), public.game9k_prepare_unlink_family(uuid,uuid,uuid), public.game9k_unlink_family(uuid,uuid,uuid,uuid), public.game9k_fence_unlink_family(uuid,uuid,uuid), public.game9k_recommend_game(uuid,text,text,uuid,uuid,uuid), public.game9k_fence_family_suggestions(uuid,uuid,uuid), public.game9k_dismiss_recommendation(uuid,uuid,uuid,uuid), public.game9k_fence_dismiss_recommendation(uuid,uuid,uuid), public.game9k_restore_suppressed_game(text,uuid,uuid,uuid), public.game9k_fence_suppressed_game(text,uuid,uuid), public.game9k_remove_recommendation(uuid,uuid,uuid,uuid), public.game9k_fence_remove_recommendation(uuid,uuid,uuid) to authenticated;
