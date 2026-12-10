-- New submissions may be associated with the submitting account's approved
-- profile. Legacy rows are deliberately not backfilled and submissions from
-- accounts without an approved profile remain possible during transition.
alter table public.game9k_submissions add column studio_profile_id uuid
  references public.game9k_studio_profiles(id) on delete set null;
create index game9k_submissions_studio_profile_idx on public.game9k_submissions(studio_profile_id) where studio_profile_id is not null;

-- The server, not the client, chooses the association. FOR SHARE serializes
-- this snapshot with profile edits/reviews. It does not imply the profile stays
-- approved, nor does it authorize publication of the game.
create function public.game9k_link_submission_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.studio_profile_id := null;
 select p.id into new.studio_profile_id from public.game9k_studio_profiles p
 where p.user_id = new.studio_user_id and p.status = 'approved' for share;
 return new;
end $$;
revoke all on function public.game9k_link_submission_profile() from public, anon, authenticated;
create trigger game9k_link_submission_profile before insert on public.game9k_submissions
for each row execute function public.game9k_link_submission_profile();
