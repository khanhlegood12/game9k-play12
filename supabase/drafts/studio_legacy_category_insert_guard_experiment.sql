-- DISPOSABLE DATABASE EXPERIMENT ONLY. Not a migration or activation plan.
-- A restrictive policy can preserve the legacy client allowlist even if a
-- future schema removes the fixed CHECK. It does not constrain table owners,
-- BYPASSRLS roles or SECURITY DEFINER writers. Registry keys here are NOT
-- evidence of publication. The multilingual RPC remains ungranted.
create policy studio_legacy_category_insert_guard_experiment
on public.game9k_submissions as restrictive for insert to authenticated
with check (categoria in ('puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'));
