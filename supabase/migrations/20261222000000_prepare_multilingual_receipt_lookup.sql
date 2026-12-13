-- Disabled preparation only. No client or service role is granted EXECUTE.
-- Do not deploy without migration-history reconciliation and independent review.
-- This bounded observation is not proof that an absent request failed: another
-- transaction may still commit, a snapshot may be stale, or older rows omitted.
create function public.game9k_prepare_multilingual_receipt_lookup(p_expected_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_expected_user is distinct from auth.uid() then raise exception 'Receipt lookup unavailable'; end if;
 with candidates as materialized (
  select r.request_id,r.submission_id,r.payload_digest,r.created_at
  from public.game9k_multilingual_requests r
  where r.owner_id=auth.uid()
  order by r.created_at desc,r.request_id desc limit 21
 ), listed as (
  select * from candidates order by created_at desc,request_id desc limit 20
 ), observed as (
  select r.request_id,r.created_at,
   case when r.submission_id is null and r.payload_digest is null then 'deleted'
        when r.submission_id is not null and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and s.id is not null then 'recorded'
        else 'unavailable' end as state,
   s.id as owned_id,s.titolo as owned_title
  from listed r left join public.game9k_submissions s on s.id=r.submission_id and s.studio_user_id=auth.uid()
 )
 select pg_catalog.jsonb_build_object(
  'items',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'request_id',o.request_id,'submission_id',case when o.state='recorded' then o.owned_id else null end,
   'created_at',o.created_at,'state',o.state,'title',case when o.state='recorded' then o.owned_title else null end
  ) order by o.created_at desc,o.request_id desc) from observed o),'[]'::jsonb),
  'has_more',(select count(*)>20 from candidates)
 ) into result;
 return result;
end $$;
revoke all on function public.game9k_prepare_multilingual_receipt_lookup(uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_receipt_lookup(uuid) from service_role; end if;
end $$;
