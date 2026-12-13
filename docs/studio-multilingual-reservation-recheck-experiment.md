# Offline reservation recheck experiment

`supabase/drafts/studio_multilingual_reservation_recheck_experiment.sql` adds an **ungranted, local-only experiment** on top of the disabled multilingual review, reservation and catalog-fixture drafts. It is not a migration, is not wired to a route, and must not be applied to a live project. Its boolean result does not authorize a PR, publication, or any other action.

For a fictional pending submission, the function checks an authenticated admin's current membership, exact review revision, a `new` decision, and an exact match between the decision and the existing reservation. It explicitly checks the ICU/server snapshot and compares the reservation with the current complete local catalog fixture, requiring the asserted fixture SHA expected by the caller. It does not modify metadata, reservations, history or receipts. A historical review receipt is not a recheck. The shared fixture collision code is also used by the reservation trigger so both local paths have the same completeness and collision rules.

The lock order in this experiment is singleton guard, admin membership, submission, metadata, reservation, then catalog fixture. Under READ COMMITTED, local tests exercise rebuild-before-check, check-before-rebuild, rollback, competing decisions, deletion and revocation. Locks persist only until the transaction completes. In particular, a fixture rebuild can introduce a collision immediately after a successful result. The test intentionally demonstrates this behavior.

## This is not a publication checkpoint

- The fixture SHA is a caller-supplied local assertion, **not proof of GitHub provenance or freshness**. Fixture content can change even if its SHA is unchanged. No trusted importer or atomic GitHub-main/merge fence exists.
- It checks only the experimental `new` reservation and fixture data. It does not validate route inventory, all labels and descriptions, the full game snapshot, profile suspension, PR/merge state, authorization at a later time, or noncompliant/privileged writers. Existing-category publication needs its own design. Unicode/ICU and all other limitations in `studio-multilingual-catalog-guard-experiment.md` remain.
- Do not remove the legacy claim guard, grant access, deploy the draft or treat a passed check as durable. A real rollout requires staging, verified pinned source snapshots, comprehensive writer/lock analysis, publication reconciliation, and explicit authorization and rollback. No live data was accessed for this experiment.

`tests/studio-multilingual-reservation-recheck-experiment.test.js` checks private default privileges including explicit service-role default function grants, tampering, stale revisions, drift and read-only effects in PGlite. With `FAMILY_TEST_PG_BIN`, the concurrency test uses disposable socket-only PostgreSQL. Neither test is PostgREST or production validation.
