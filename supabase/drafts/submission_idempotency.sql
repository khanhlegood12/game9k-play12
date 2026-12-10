-- DRAFT ONLY: not applied to production. Review retention, rollout and
-- concurrency before moving into migrations. Legacy direct inserts remain.
alter table public.game9k_submissions add column submission_request_id uuid;
create unique index game9k_submission_request_once
 on public.game9k_submissions(studio_user_id,submission_request_id)
 where submission_request_id is not null;

-- A logical retry must carry the same owner, key and exact payload. The key is
-- not globally unique: two owners can independently use the same UUID.
create function public.game9k_submit_game_once(
 p_expected_user_id uuid,p_request_id uuid,p_studio_name text,p_title text,
 p_url text,p_img text,p_description text,p_category text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_existing public.game9k_submissions%rowtype;
begin
 if auth.uid() is null or auth.uid() is distinct from p_expected_user_id or p_request_id is null then
  raise exception 'Not authorized';
 end if;
 insert into public.game9k_submissions(studio_user_id,submission_request_id,studio_name,titolo,url,img,"desc",categoria)
 values(auth.uid(),p_request_id,p_studio_name,p_title,p_url,p_img,p_description,p_category)
 on conflict (studio_user_id,submission_request_id) where submission_request_id is not null do nothing
 returning id into v_id;
 if v_id is not null then return v_id; end if;
 select * into v_existing from public.game9k_submissions where studio_user_id=auth.uid() and submission_request_id=p_request_id;
 if not found or row(v_existing.studio_name,v_existing.titolo,v_existing.url,v_existing.img,v_existing."desc",v_existing.categoria)
  is distinct from row(p_studio_name,p_title,p_url,p_img,p_description,p_category) then
  raise exception 'Request key conflict';
 end if;
 return v_existing.id;
end $$;
revoke all on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.game9k_submit_game_once(uuid,uuid,text,text,text,text,text,text) to authenticated;
