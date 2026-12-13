# Studio release preflight — read-only, not a deployment procedure

## Current observed blockers

A read-only Supabase metadata inspection found that the live migration history ends with the Studio `submission_pr_match` migration under a remote-generated version. The repository's `20261216000000_submission_column_grants.sql` and `20261217000000_require_owned_studio_profile.sql` do not appear in that history. Migration versions for earlier Studio and Funding changes also differ between the repository and Supabase; do **not** run an automatic migration push, repair, or mark anything as applied based on matching names alone.

The live `game9k_link_submission_profile` trigger still links only an **approved** profile. It does not implement the merged repository migration's requirement to link the owner's current draft, pending, approved, or rejected profile and reject suspended/mismatched profiles. Consequently, a submission made while the owner's profile is not approved can be accepted without a linked profile under the older trigger; this is different from the intended rule and must not be described as already fixed on live. Existing historical submissions must not be backfilled or changed without a separately reviewed plan.

The metadata check also found that the authenticated role retains table-level SELECT on submissions and effective SELECT on `pr_url`. Existing RLS policies still apply; this finding does **not** mean all submissions are public. The repository's column-grants migration is intended to restrict those privileges and the admin path reads via an authorization-checked RPC. Its deployment requires compatibility verification, including currently running clients. The experimental details table is absent on live, as expected for an undeployed draft.

## Diagnostic tooling

`supabase/preflight/studio_release_readonly.sql` returns one metadata-only JSON object: schema objects, trigger/function fingerprints, effective privileges and RLS status. It does not read submission rows or alter the database. The offline checker compares that object against the exact reviewed link-trigger source in the repository:

```sh
# Feed only the inventory JSON object from the read-only SQL, not credentials.
node scripts/studio-release-preflight.js < inventory.json
```

`blocked` identifies unmet prerequisites; missing or malformed values block. `prerequisites_match_only` means only the narrow checks in this tool match; it is **not** authorization to deploy, evidence that PostgREST or every client is compatible, or proof that the multilingual/category feature works. Source fingerprint checks are deliberately conservative and will require review even for semantically harmless function changes. The tool does not connect to Supabase, repair migration history or write production data.

Local PGlite tests exercise both the old schema and repository migrations, including disabled triggers and missing metadata. Before any live change, independently compare schema definitions, grants, RLS, trigger function and migration history with backups; test both old and new clients in an authorized isolated environment; review rollback and release order. The earlier attempt to create a Supabase staging branch returned `entitlement_required`. The user explicitly ruled out upgrading or bypassing that restriction, so do not retry by changing plan or creating an alternate project.

The repository also contains a preparatory category registry migration; its original CHECK stays in force and no new category is enabled. It has not been applied to live and is outside the preflight checks. See `docs/studio-category-registry-stage.md` for lock and synchronization limits.

A separate empty multilingual metadata preparation migration is also in the repository but outside this preflight. It has not been applied live and denies legacy PR claims outside READ COMMITTED. See `docs/studio-multilingual-preparation.md` before considering it.

The later multilingual submission RPC migration is also unverified by this preflight, remains disabled and has not been applied live. See `docs/studio-multilingual-submit-preparation.md`.

The new category/description functionality is still an isolated prototype. Its real form/API integration, idempotent request lifecycle, category synchronization, PR recovery, full authorization and safe promotion/release of category reservations remain unimplemented. A metadata match here is not a substitute for those requirements.

Until the trigger history is reconciled and deployed, the Studio form describes profile association cautiously: it uses the profile name and game review is separate, but submissions from an unapproved profile may lack the profile link. The browser gate still permits draft, pending, approved and rejected profiles and blocks suspended ones; this copy change does not alter database authorization, fix existing rows, or guarantee association on live.
