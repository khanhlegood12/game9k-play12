# Publication evidence and recovery experiments

**Not connected to production and not a release procedure.** These files model a proposed future path from a reviewed category and language-tagged descriptions to a GitHub PR. They do not change the real Studio form, admin API, live database or GitHub. The submission feature remains incomplete.

- `studio-publication-bridge-draft.js` constructs proposed files from an already claimed, reviewed snapshot and checks exact content and paths. It is not an authorization check.
- `studio-github-publication-verifier-draft.js` and `studio-github-evidence-reader-draft.js` experiment with immutable commit/tree/blob evidence, exact expected content, reviewed revision and branch/PR identity. A changed base, missing or unexpected content, truncated tree or changed branch fails closed.
- `studio-github-create-pr-draft.js` models deterministic branch creation and recovery after a lost response. `studio-publication-checkpoint-draft.js` models a separate transactional DB snapshot check. The tests use PGlite and entirely fictional in-memory GitHub objects.
- The draft read/write transport adapters require an explicitly injected fetch implementation and reject the direct global fetch. Tests inject fake implementations only. This is an accidental-use guard, **not a network sandbox**: a wrapper around a real client could still send requests. Never use real credentials or connect these drafts to production.

## Known blockers

The checks require independently authenticated admin membership, authoritative DB data, a durable claim, exact review revision, complete route inventory and authenticated GitHub evidence. More importantly, neither repeated GitHub reads nor a database checkpoint can prevent the base branch, review, or membership from changing immediately afterward. A head-SHA merge fence alone does not fence `main`. There is no atomic transaction across Supabase and GitHub. PostgREST behavior, reconciliation of ambiguous writes, data retention, legacy clients and migrations/rollback also require review. Repository route scanning cannot see hosting-dashboard rewrites, custom domains or proxies.

Do not enable a production writer, auto-merge or present these checks as authorization until the whole lifecycle has a reviewed concurrency and recovery design and isolated end-to-end verification. No database migration or external operation is performed by the tests.

A read-only inspection of the repository's `main` branch protection returned HTTP 403 (`Resource not accessible by integration`) for the current GitHub connection. A ruleset-list response was empty; it does not prove that branch protection or inherited organization rules are absent. Do not assume a strict up-to-date-base requirement, bypass restrictions or any other protection until an authorized maintainer independently verifies the effective settings. No settings were changed.
