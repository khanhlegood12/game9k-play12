# Studio submission details — isolated SQL experiment

**Do not deploy or apply this file to Supabase.** `supabase/drafts/studio_submission_details.sql` is an incomplete local-only experiment, not a migration. It changes constraints, creates tables/triggers/RPCs, and grants authenticated execution; running it on a real database would change behavior immediately. The real Studio form and admin UI do not call it.

The experiment models the requested semantics against fictional data:

- Store English plus the active interface-language description; English interface uses only the English field. Local validation uses the same UTF-16 length and whitespace rules tested in JavaScript.
- Allow an owner with an eligible Studio profile to submit an existing category or propose a name. A proposal remains private until a later reviewed publication workflow.
- Allow an admin to edit the **newly proposed** category name/key or choose an existing category. Existing catalog category names are not renamed. Record a review revision and history, and reserve new keys/names during review.
- Serialize competing review decisions in this particular prototype and retain reservations for closed PRs, which can be reopened. Reservations normalize compatibility forms (NFKC), trim the JavaScript whitespace set, use locale-neutral ICU lowercasing and compare the result bytewise. This reduces locale-dependent duplicates and fails if that ICU collation is unavailable. It does not establish equivalence for all Unicode strings: PostgreSQL and JavaScript may use different ICU/Unicode versions, collation versions can change, and published-label collisions still need independent validation.

## Important limitations

This experiment is **not production-ready**: submission and review RPCs are not idempotent; the old PR claim does not fence the review revision; admin revocation/session changes are not fenced across GitHub; and category reservation release/promotion, complete route inventory, database/catalog synchronization, Unicode/collation rules, audited rollback and actual PostgREST behavior remain unresolved. The singleton review guard trades throughput for partial deadlock avoidance and is not a proof that all lock paths are safe. Direct legacy writers and mixed-version rollout need separate handling. Supabase live currently differs from the repository migration history; consult `docs/studio-release-preflight.md` before considering any future change.

`tests/studio-submission-details-draft.test.js` runs only against local PGlite with fictional identities and exercises all 12 UI languages, permissions, review, descriptions, reservations and rollback. `tests/studio-submission-details-concurrency-draft.test.js` can additionally use a disposable socket-only PostgreSQL when `FAMILY_TEST_PG_BIN` points to local PostgreSQL binaries. Neither test connects to a real project, creates a PR or proves production readiness.
