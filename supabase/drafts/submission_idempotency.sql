-- DRAFT ONLY: not applied to production. The private ledger retains a copy of
-- submitted content; retention, privacy and deletion need review first.
create table public.game9k_submission_requests (
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb not null,
 submission_id uuid references public.game9k_submissions(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key (owner_id,request_id)
);
alter table public.game9k_submission_requests enable row level security;
revoke all on public.game9k_submission_requests from public,anon,authenticated;

-- Reservation, submission, triggers and receipt are one transaction. The
-- unique key serializes concurrent calls for the same owner and request.
create function public.game9k_submit_game_once(
 p_expected_user_id uuid,p_request_id uuid,p_studio_name text,p_title text,
 p_url text,p_img text,p_description text,p_category text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_inserted boolean; v_existing public.game9k_submission_requests%rowtype;
 v_payload jsonb := jsonb_build_array(p_studio_name,p_title,p_url,p_img,p_description,p_category);
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id or p_request_id is null then
  raise exception 'Not authorized';
 end if;
 insert into public.game9k_submission_requests(owner_id,request_id,payload)
 values(auth.uid(),p_request_id,v_payload) on conflict do nothing;
 v_inserted := found;
 if v_inserted then
  insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria)
  values(auth.uid(),p_studio_name,p_title,p_url,p_img,p_description,p_category) returning id into v_id;
  update public.game9k_submission_requests set submission_id=v_id where owner_id=auth.uid() and request_id=p_request_id;
  return v_id;
 end if;
 select * into v_existing from public.game9k_submission_requests where owner_id=auth.uid() and request_id=p_request_id for update;
 if not found or v_existing.payload is distinct from v_payload then raise exception 'Request key conflict'; end if;
 -- A deleted submission leaves a tombstone; no automatic recreation.
 if v_existing.submission_id is null then raise exception 'Submission no longer available'; end if;
 return v_existing.submission_id;
end $$;
revoke all on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) to authenticated;
