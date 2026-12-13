-- Disabled preparation only. No client or service role receives EXECUTE.
-- A null result is an observation, not proof that the request failed: it
-- could be in flight, deleted with its owner, or invisible to this snapshot.
create function public.game9k_prepare_multilingual_receipt_by_request(p_expected_user uuid,p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() or p_request_id is null then raise exception 'Receipt lookup unavailable'; end if;
 select pg_catalog.jsonb_build_object(
  'request_id',r.request_id,'created_at',r.created_at,
  'state',case when r.submission_id is null and r.payload_digest is null then 'deleted'
               when r.submission_id is not null and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and s.id is not null then 'recorded'
               else 'unavailable' end,
  'submission_id',case when r.submission_id is not null and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and s.id is not null then s.id else null end,
  'title',case when r.submission_id is not null and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and s.id is not null then s.titolo else null end
 ) into result
 from public.game9k_multilingual_requests r
 left join public.game9k_submissions s on s.id=r.submission_id and s.studio_user_id=auth.uid()
 where r.owner_id=auth.uid() and r.request_id=p_request_id;
 return result;
end $$;
revoke all on function public.game9k_prepare_multilingual_receipt_by_request(uuid,uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_receipt_by_request(uuid,uuid) from service_role; end if;
end $$;
