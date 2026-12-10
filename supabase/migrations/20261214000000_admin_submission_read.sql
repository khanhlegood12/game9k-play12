-- Preparatory admin-only read path for submission review. This does not yet
-- revoke the legacy table grant: owner reconciliation/publication still use it.
create function public.game9k_admin_submissions()
returns setof public.game9k_submissions
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.game9k_is_admin() then
  raise exception 'Not authorized' using errcode = '42501';
 end if;
 return query select s.* from public.game9k_submissions s;
end $$;
revoke all on function public.game9k_admin_submissions() from public, anon, authenticated;
grant execute on function public.game9k_admin_submissions() to authenticated;
