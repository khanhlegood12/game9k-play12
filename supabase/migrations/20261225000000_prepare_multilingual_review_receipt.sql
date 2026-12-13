-- Disabled preparation only. This point-in-time observation does not prove
-- that the caller's local decision payload matches the historical receipt,
-- that a missing request failed, or that a decision remains current. It does
-- not grant publication authority. No client/service role receives EXECUTE.
create function public.game9k_prepare_multilingual_review_receipt(
 p_expected_admin uuid,p_submission uuid,p_request_id uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_expected_admin is distinct from auth.uid() or p_submission is null or p_request_id is null then raise exception 'Review receipt unavailable'; end if;
 if pg_catalog.current_setting('transaction_isolation')<>'read committed' then raise exception 'Unsupported transaction isolation'; end if;
 -- Serialize with membership revocation for the duration of this transaction.
 perform 1 from public.game9k_admins where user_id=auth.uid() for share;
 if not found then raise exception 'Review receipt unavailable'; end if;
 select pg_catalog.jsonb_build_object(
  'request_id',r.request_id,'created_at',r.created_at,
  'state',case when r.submission_id is null and r.payload_digest is null and r.result_revision is null then 'deleted'
               when r.submission_id=p_submission and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and r.result_revision is not null and s.id is not null then 'recorded'
               else 'unavailable' end,
  'submission_id',case when r.submission_id=p_submission and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and r.result_revision is not null and s.id is not null then r.submission_id else null end,
  'revision',case when r.submission_id=p_submission and r.payload_digest is not null and pg_catalog.octet_length(r.payload_digest)=32 and r.result_revision is not null and s.id is not null then r.result_revision else null end
 ) into result
 from public.game9k_multilingual_review_requests r
 left join public.game9k_submissions s on s.id=r.submission_id
 where r.reviewer_id=auth.uid() and r.request_id=p_request_id;
 return result;
end $$;
revoke all on function public.game9k_prepare_multilingual_review_receipt(uuid,uuid,uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then revoke all on function public.game9k_prepare_multilingual_review_receipt(uuid,uuid,uuid) from service_role; end if;
end $$;
