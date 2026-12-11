-- DRAFT ONLY. Not a migration; no producer, UI integration or rollout yet.
-- Content is private to its recipient. An experimental service-only producer
-- is below; clients cannot create or directly modify notification records.
create table public.game9k_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 body text not null default '' check (char_length(body) <= 2000),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 unique (recipient_id,event_id)
);
create index game9k_notifications_recipient_order_idx
 on public.game9k_notifications(recipient_id,created_at desc,id desc);
alter table public.game9k_notifications enable row level security;
revoke all on public.game9k_notifications from public, anon, authenticated;
grant select (id,title,body,created_at,read_at) on public.game9k_notifications to authenticated;
create policy notifications_recipient_read on public.game9k_notifications for select to authenticated
 using (recipient_id = auth.uid());

-- Keep the first read timestamp on repeated calls. Returns false for a missing
-- or another user's notification without disclosing which case occurred.
-- The expected-user comparison fences an identity switch, not authorization.
create function public.game9k_mark_notification_read(p_id uuid,p_expected_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_updated boolean;
begin
 if auth.uid() is null or p_expected_user_id is null or auth.uid() <> p_expected_user_id then raise exception 'Not authorized'; end if;
 update public.game9k_notifications
 set read_at = coalesce(read_at, clock_timestamp())
 where id = p_id and recipient_id = auth.uid();
 v_updated := found;
 return v_updated;
end $$;
revoke all on function public.game9k_mark_notification_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.game9k_mark_notification_read(uuid,uuid) to authenticated;

-- Read as the invoking user so table column grants and RLS remain in force.
-- Cursor fields must be provided together; callers restart when filter changes.
create function public.game9k_list_notifications(
 p_expected_user_id uuid,
 p_unread_only boolean default false,
 p_before_created_at timestamptz default null,
 p_before_id uuid default null,
 p_limit integer default 8
) returns table(id uuid,title text,body text,created_at timestamptz,read_at timestamptz)
language plpgsql stable security invoker set search_path = '' as $$
begin
 if auth.uid() is null or p_expected_user_id is null or auth.uid() <> p_expected_user_id then raise exception 'Not authorized'; end if;
 if p_unread_only is null or p_limit is null or p_limit < 1 or p_limit > 8
  or ((p_before_created_at is null) <> (p_before_id is null)) then
  raise exception 'Invalid notification query';
 end if;
 return query
 select n.id,n.title,n.body,n.created_at,n.read_at
 from public.game9k_notifications n
 where (not p_unread_only or n.read_at is null)
  and (p_before_created_at is null or (n.created_at,n.id) < (p_before_created_at,p_before_id))
 order by n.created_at desc,n.id desc limit p_limit;
end $$;
revoke all on function public.game9k_list_notifications(uuid,boolean,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.game9k_list_notifications(uuid,boolean,timestamptz,uuid,integer) to authenticated;

-- Service-role access is a privileged trust boundary. Event IDs must be stable
-- per logical event and recipient. A conflicting replay never alters content.
create function public.game9k_create_notification(
 p_recipient_id uuid,p_event_id uuid,p_title text,p_body text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_existing public.game9k_notifications%rowtype;
begin
 if p_recipient_id is null or p_event_id is null or p_title is null
  or char_length(btrim(p_title)) not between 1 and 160
  or p_body is null or char_length(p_body)>2000 then
  raise exception 'Invalid notification';
 end if;
 insert into public.game9k_notifications(recipient_id,event_id,title,body)
 values(p_recipient_id,p_event_id,p_title,p_body)
 on conflict (recipient_id,event_id) do nothing returning id into v_id;
 if v_id is not null then return v_id; end if;
 select * into v_existing from public.game9k_notifications
  where recipient_id=p_recipient_id and event_id=p_event_id;
 if not found or v_existing.title is distinct from p_title or v_existing.body is distinct from p_body then
  raise exception 'Notification event conflict';
 end if;
 return v_existing.id;
end $$;
revoke all on function public.game9k_create_notification(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.game9k_create_notification(uuid,uuid,text,text) to service_role;
