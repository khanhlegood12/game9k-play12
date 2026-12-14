-- EXPERIMENT ONLY. NOT A MIGRATION. Do not apply to live Supabase.
-- This isolated design is deliberately inert to anon/authenticated roles:
-- all table and function privileges are revoked. It has no moderation,
-- retention, trusted catalog synchronization, rate limiting or production UI.
-- Do not grant permissions outside a disposable test database.

create table public.game9k_hub_catalog_draft (
 id uuid primary key default gen_random_uuid(),
 -- Hash of exact approved catalog URL, never derived from user input here.
 source_key text not null unique check(source_key ~ '^[a-f0-9]{64}$'),
 active boolean not null default true
);
create table public.game9k_hub_profiles_draft (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and username <> 'settings'),
 display_name text not null check(char_length(display_name) between 1 and 80 and btrim(display_name)<>''),
 bio text not null default '' check(char_length(bio)<=500),
 declared_role text not null check(declared_role in ('player','parent')),
 is_public boolean not null default true,
 created_at timestamptz not null default clock_timestamp(),
 revision uuid not null default gen_random_uuid()
);
create table public.game9k_hub_reviews_draft (
 user_id uuid not null references public.game9k_hub_profiles_draft(user_id) on delete cascade,
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 rating smallint not null check(rating between 1 and 5),
 content text not null default '' check(char_length(content)<=2000),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 revision uuid not null default gen_random_uuid(),
 primary key(user_id,game_id)
);
create index game9k_hub_review_game_draft_idx on public.game9k_hub_reviews_draft(game_id,created_at desc,user_id);
create table public.game9k_hub_status_draft (
 user_id uuid not null references public.game9k_hub_profiles_draft(user_id) on delete cascade,
 game_id uuid not null references public.game9k_hub_catalog_draft(id) on delete restrict,
 status text not null check(status in ('played','playing','planned','dropped')),
 revision uuid not null default gen_random_uuid(),
 primary key(user_id,game_id)
);

alter table public.game9k_hub_catalog_draft enable row level security;
alter table public.game9k_hub_profiles_draft enable row level security;
alter table public.game9k_hub_reviews_draft enable row level security;
alter table public.game9k_hub_status_draft enable row level security;
revoke all on public.game9k_hub_catalog_draft,public.game9k_hub_profiles_draft,public.game9k_hub_reviews_draft,public.game9k_hub_status_draft from public,anon,authenticated;
-- Public data, if ever enabled, must use dedicated minimal-output RPCs.
-- No direct client table access, even when an authenticated user owns a row.

-- No invisible-only name from the ECMAScript whitespace set. This is not a
-- spoof/confusable detector. Controls and bidi marks are not allowed in names.
create function public.game9k_hub_visible_name_draft(p text) returns boolean language sql immutable set search_path='' as $$
 select p is not null and char_length(p) between 1 and 80
   and pg_catalog.btrim(p,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')<>''
   and p=pg_catalog.btrim(p,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
   and p !~ '[[:cntrl:]]' and p !~ U&'[\0080-\009F]'
   and pg_catalog.translate(p,chr(1564)||chr(8206)||chr(8207)||chr(8232)||chr(8233)||chr(8234)||chr(8235)||chr(8236)||chr(8237)||chr(8238)||chr(8294)||chr(8295)||chr(8296)||chr(8297),'')=p
$$;
revoke all on function public.game9k_hub_visible_name_draft(text) from public,anon,authenticated;

-- A null revision means create only; later changes must match a prior read.
-- 13+ is a self-declaration, never proof of age or guardianship. The explicit
-- review-public confirmation warns that reviews remain public even if private.
create function public.game9k_hub_save_profile_draft(
 p_expected_user uuid,p_expected_revision uuid,p_username text,p_name text,p_bio text,
 p_role text,p_public boolean,p_declared_13 boolean,p_reviews_public boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); next_revision uuid;
begin
 if uid is null or p_expected_user is distinct from uid or p_username is null or p_username !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' or p_username='settings'
  or not public.game9k_hub_visible_name_draft(p_name) or p_bio is null or char_length(p_bio)>500
  or p_role is null or p_role not in ('player','parent') or p_public is null or p_declared_13 is distinct from true or p_reviews_public is distinct from true then raise exception 'Profile unavailable';end if;
 if p_expected_revision is null then
  insert into public.game9k_hub_profiles_draft(user_id,username,display_name,bio,declared_role,is_public)
  values(uid,p_username,p_name,p_bio,p_role,p_public) on conflict do nothing returning revision into next_revision;
 else
  update public.game9k_hub_profiles_draft set username=p_username,display_name=p_name,bio=p_bio,declared_role=p_role,is_public=p_public,revision=gen_random_uuid()
  where user_id=uid and revision=p_expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'Profile unavailable';end if;
 return next_revision;
exception when unique_violation then raise exception 'Profile unavailable';
end $$;

create function public.game9k_hub_own_profile_draft(p_expected_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;uid uuid:=auth.uid();
begin
 if uid is null or p_expected_user is distinct from uid then raise exception 'Profile unavailable';end if;
 select jsonb_build_object('username',username,'name',display_name,'bio',bio,'role',declared_role,'public',is_public,'revision',revision) into result from public.game9k_hub_profiles_draft where user_id=uid;
 return result; -- null means no profile, not an authentication success signal.
end $$;

create function public.game9k_hub_save_review_draft(p_expected_user uuid,p_game uuid,p_profile_revision uuid,p_expected_revision uuid,p_rating integer,p_content text,p_confirm_public boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); next_revision uuid;
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null or p_profile_revision is null or p_rating is null or p_rating not between 1 and 5 or p_content is null or char_length(p_content)>2000 or p_confirm_public is distinct from true then raise exception 'Review unavailable';end if;
 -- Serialize with profile deletion and catalog withdrawal, not just a stale read.
 perform 1 from public.game9k_hub_profiles_draft where user_id=uid and revision=p_profile_revision for share;if not found then raise exception 'Review unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=p_game and active for share;if not found then raise exception 'Review unavailable';end if;
 if p_expected_revision is null then
  insert into public.game9k_hub_reviews_draft(user_id,game_id,rating,content) values(uid,p_game,p_rating,p_content) on conflict do nothing returning revision into next_revision;
 else
  update public.game9k_hub_reviews_draft set rating=p_rating,content=p_content,updated_at=clock_timestamp(),revision=gen_random_uuid() where user_id=uid and game_id=p_game and revision=p_expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'Review unavailable';end if;
 return next_revision;
end $$;
create function public.game9k_hub_delete_review_draft(p_expected_user uuid,p_game uuid,p_expected_revision uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null or p_expected_revision is null then raise exception 'Review unavailable';end if;
 delete from public.game9k_hub_reviews_draft where user_id=uid and game_id=p_game and revision=p_expected_revision;
 if not found then raise exception 'Review unavailable';end if;return true;
end $$;
create function public.game9k_hub_own_review_draft(p_expected_user uuid,p_game uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;uid uuid:=auth.uid();
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null then raise exception 'Review unavailable';end if;
 select jsonb_build_object('rating',rating,'content',content,'revision',revision) into result from public.game9k_hub_reviews_draft where user_id=uid and game_id=p_game;
 return result;
end $$;

create function public.game9k_hub_save_status_draft(p_expected_user uuid,p_game uuid,p_profile_revision uuid,p_expected_revision uuid,p_status text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); next_revision uuid;
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null or p_profile_revision is null or p_status is null or p_status not in ('played','playing','planned','dropped') then raise exception 'Status unavailable';end if;
 perform 1 from public.game9k_hub_profiles_draft where user_id=uid and revision=p_profile_revision for share;if not found then raise exception 'Status unavailable';end if;
 perform 1 from public.game9k_hub_catalog_draft where id=p_game and active for share;if not found then raise exception 'Status unavailable';end if;
 if p_expected_revision is null then
  insert into public.game9k_hub_status_draft(user_id,game_id,status) values(uid,p_game,p_status) on conflict do nothing returning revision into next_revision;
 else
  update public.game9k_hub_status_draft set status=p_status,revision=gen_random_uuid() where user_id=uid and game_id=p_game and revision=p_expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'Status unavailable';end if;
 return next_revision;
end $$;
create function public.game9k_hub_delete_status_draft(p_expected_user uuid,p_game uuid,p_expected_revision uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null or p_expected_revision is null then raise exception 'Status unavailable';end if;
 delete from public.game9k_hub_status_draft where user_id=uid and game_id=p_game and revision=p_expected_revision;
 if not found then raise exception 'Status unavailable';end if;return true;
end $$;

create function public.game9k_hub_own_status_draft(p_expected_user uuid,p_game uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;uid uuid:=auth.uid();
begin
 if uid is null or p_expected_user is distinct from uid or p_game is null then raise exception 'Status unavailable';end if;
 select jsonb_build_object('status',status,'revision',revision) into result from public.game9k_hub_status_draft where user_id=uid and game_id=p_game;
 return result;
end $$;

-- Minimal public profile read. A private or missing username both return null.
-- This does not guarantee revocation after a result leaves the database.
create function public.game9k_hub_public_profile_draft(p_username text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('username',p.username,'name',p.display_name,'bio',p.bio,'role',p.declared_role,'member_month',pg_catalog.to_char(p.created_at at time zone 'UTC','YYYY-MM'))
 from public.game9k_hub_profiles_draft p where p.username=p_username and p.is_public
$$;
-- Explicit product decision: reviews remain public, with display name, when
-- profile is private. A private username and all bio/role/user IDs stay hidden.
-- A 20-row read is only a point-in-time preview, not complete pagination.
create function public.game9k_hub_public_reviews_draft(p_game uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('reviews',coalesce(jsonb_agg(jsonb_build_object('name',x.display_name,'username',case when x.is_public then x.username else null end,'rating',x.rating,'content',x.content,'date',x.review_day) order by x.created_at desc,x.user_id) filter(where x.position<=20),'[]'::jsonb),'has_more',coalesce(bool_or(x.position>20),false))
 from (
  select p.display_name,p.username,p.is_public,r.rating,r.content,r.created_at,r.user_id,(r.created_at at time zone 'UTC')::date::text review_day,
   row_number() over(order by r.created_at desc,r.user_id) position
  from public.game9k_hub_reviews_draft r join public.game9k_hub_profiles_draft p on p.user_id=r.user_id
  join public.game9k_hub_catalog_draft g on g.id=r.game_id and g.active
  where r.game_id=p_game order by r.created_at desc,r.user_id limit 21
 ) x
$$;
revoke all on function public.game9k_hub_save_profile_draft(uuid,uuid,text,text,text,text,boolean,boolean,boolean),public.game9k_hub_own_profile_draft(uuid),public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean),public.game9k_hub_delete_review_draft(uuid,uuid,uuid),public.game9k_hub_own_review_draft(uuid,uuid),public.game9k_hub_save_status_draft(uuid,uuid,uuid,uuid,text),public.game9k_hub_delete_status_draft(uuid,uuid,uuid),public.game9k_hub_own_status_draft(uuid,uuid),public.game9k_hub_public_profile_draft(text),public.game9k_hub_public_reviews_draft(uuid) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 revoke all on public.game9k_hub_catalog_draft,public.game9k_hub_profiles_draft,public.game9k_hub_reviews_draft,public.game9k_hub_status_draft from service_role;
 revoke all on function public.game9k_hub_visible_name_draft(text),public.game9k_hub_save_profile_draft(uuid,uuid,text,text,text,text,boolean,boolean,boolean),public.game9k_hub_own_profile_draft(uuid),public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean),public.game9k_hub_delete_review_draft(uuid,uuid,uuid),public.game9k_hub_own_review_draft(uuid,uuid),public.game9k_hub_save_status_draft(uuid,uuid,uuid,uuid,text),public.game9k_hub_delete_status_draft(uuid,uuid,uuid),public.game9k_hub_own_status_draft(uuid,uuid),public.game9k_hub_public_profile_draft(text),public.game9k_hub_public_reviews_draft(uuid) from service_role;
 end if;end$$;
