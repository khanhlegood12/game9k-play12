-- ISOLATED EXPERIMENT ONLY. Requires studio_submission_details_once.sql.
-- Not a migration; never deploy or connect to live data. This read-only lookup
-- lists at most 20 recent requests for the authenticated owner. It returns no
-- unpublished descriptions or URLs. It cannot prove an absent request failed:
-- another transaction may still be running, or an older receipt may be omitted.
create function public.game9k_recent_submission_receipts_draft(p_expected_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() then raise exception 'Receipt lookup unavailable'; end if;
 with candidates as materialized (
  select r.request_id,r.submission_id,r.payload,r.created_at
  from public.game9k_submission_detail_requests_draft r
  where r.owner_id=auth.uid()
  order by r.created_at desc,r.request_id desc limit 21
 ), listed as (
  select * from candidates order by created_at desc,request_id desc limit 20
 )
 select jsonb_build_object(
  'items',coalesce((select jsonb_agg(jsonb_build_object(
   'request_id',r.request_id,'submission_id',r.submission_id,'created_at',r.created_at,
   -- Never call jsonb_array_length on a scalar/corrupt payload. SQL boolean
   -- expressions can be reordered, whereas nested CASE fences evaluation.
   'state',case when r.submission_id is null and r.payload is null then 'deleted'
                when r.submission_id is not null and jsonb_typeof(r.payload)='array' then
                 case when jsonb_array_length(r.payload)=9 and jsonb_typeof(r.payload->1)='string' then 'recorded' else 'unavailable' end
                else 'unavailable' end,
   'title',case when r.submission_id is not null and jsonb_typeof(r.payload)='array' then
                 case when jsonb_array_length(r.payload)=9 and jsonb_typeof(r.payload->1)='string' then r.payload->>1 else null end
                else null end
  ) order by r.created_at desc,r.request_id desc) from listed r),'[]'::jsonb),
  'has_more',(select count(*)>20 from candidates)
 ) into result;
 return result;
end $$;
revoke all on function public.game9k_recent_submission_receipts_draft(uuid) from public,anon,authenticated;
grant execute on function public.game9k_recent_submission_receipts_draft(uuid) to authenticated;
