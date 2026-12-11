-- EXPERIMENT ONLY: apply after account_notifications.sql in a disposable DB.
-- Not a migration or retention policy. No production producer calls this.
-- The tombstone retains recipient and event IDs until account deletion. These
-- identifiers may still be personal data; indefinite retention is not approved.
alter table public.game9k_notifications add column deleted_at timestamptz;
drop policy notifications_recipient_read on public.game9k_notifications;
create policy notifications_recipient_read on public.game9k_notifications for select to authenticated
 using (recipient_id = auth.uid() and deleted_at is null);

-- A privileged service may scrub content; no client can execute this function.
-- The service must independently authorize its caller and the deletion request.
create function public.game9k_scrub_notification(p_recipient_id uuid,p_event_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if p_recipient_id is null or p_event_id is null then raise exception 'Invalid notification'; end if;
 -- Inserting a tombstone for an unseen event shares the producer's unique key:
 -- either transaction order blocks a later creation of this recipient/event.
 -- This permits tombstones for events that never existed; abuse/retention gates
 -- and service-side authorization must be designed before any real use.
 insert into public.game9k_notifications as n(recipient_id,event_id,title,body,deleted_at)
 values(p_recipient_id,p_event_id,'[deleted]','',clock_timestamp())
 on conflict (recipient_id,event_id) do update
 set title='[deleted]',body='',read_at=null,deleted_at=coalesce(n.deleted_at,excluded.deleted_at);
 return true;
end $$;
revoke all on function public.game9k_scrub_notification(uuid,uuid) from public,anon,authenticated;
grant execute on function public.game9k_scrub_notification(uuid,uuid) to service_role;

-- A hidden tombstone must not be mutated by a stale mark-read operation.
create or replace function public.game9k_mark_notification_read(p_id uuid,p_expected_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_found boolean;
begin
 if auth.uid() is null or p_expected_user_id is null or auth.uid() <> p_expected_user_id then raise exception 'Not authorized'; end if;
 update public.game9k_notifications set read_at = coalesce(read_at,clock_timestamp())
 where id = p_id and recipient_id = auth.uid() and deleted_at is null;
 v_found := found;
 return v_found;
end $$;

-- After scrubbing, even an exact replay is rejected. No content fingerprint or
-- old message body is retained; callers must not blindly retry this error.
create or replace function public.game9k_create_notification(
 p_recipient_id uuid,p_event_id uuid,p_title text,p_body text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_existing public.game9k_notifications%rowtype;
begin
 if p_recipient_id is null or p_event_id is null or p_title is null
  or char_length(btrim(p_title)) not between 1 and 160
  or p_body is null or char_length(p_body)>2000 then raise exception 'Invalid notification'; end if;
 insert into public.game9k_notifications(recipient_id,event_id,title,body)
 values(p_recipient_id,p_event_id,p_title,p_body)
 on conflict (recipient_id,event_id) do nothing returning id into v_id;
 if v_id is not null then return v_id; end if;
 select * into v_existing from public.game9k_notifications
 where recipient_id=p_recipient_id and event_id=p_event_id;
 if not found or v_existing.deleted_at is not null or v_existing.title is distinct from p_title or v_existing.body is distinct from p_body then
  raise exception 'Notification event conflict';
 end if;
 return v_existing.id;
end $$;
