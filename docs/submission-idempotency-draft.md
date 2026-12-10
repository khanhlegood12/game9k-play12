# Studio submission idempotency prototype

This is an **isolated draft**, not a migration or deployed feature. The Studio UI still uses direct inserts and its local timeout/confirmation fence. Nothing here prevents duplicate submissions in production.

The draft `supabase/drafts/submission_idempotency.sql` proposes a private owner/request-key ledger with an immutable exact payload snapshot and an authenticated security-definer RPC. A matching retry returns the original ID even if a trusted process edits the submission; a different payload is rejected. Reservation, submission, profile-link and history triggers, and the receipt commit atomically. A row DELETE redacts the ledger payload transactionally and leaves a key-only tombstone so a retry does not recreate it. The reference [game9k-play Studio review history](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261213000000_studio_review_log.sql) informed consideration of private history and deletion boundaries; it is not an idempotency implementation.

## Limits and release gates

- The ledger stores an extra payload copy while the submission exists. Row DELETE clears the live payload and ID but retains owner ID, request key and timestamp. This is logical redaction, not guaranteed physical erasure: MVCC, WAL, replicas and backups can retain prior data. TRUNCATE and privileged trigger bypass are outside this mechanism. RLS and revoked grants are not legal/privacy approval. Determine retention, owner deletion, backups, audit and future cleanup before rollout. Removing the tombstone permits a later retry to create a duplicate.
- Legacy direct inserts remain permitted and have no key. This design only deduplicates callers that actually reuse the key and exact payload. Do not revoke legacy inserts without inventorying old clients.
- The frontend must retain the same key **and original exact payload** across timeouts, refreshes and account changes, with an explicit privacy/retention design. Never silently retry modified content with the same key. A distinct intentional submission needs a new key. No client implementation is included.
- The RPC does not make an unapproved profile mandatory, does not backfill, and does not change publication. Service access, role inheritance and future grants need review. A successful read before an in-flight request commits cannot prove that no submission exists.
- PGlite and disposable PostgreSQL tests exercise retries, conflicts, rollback, private ledger, deletion and concurrent same-key calls; these do not validate deployed PostgREST, app authentication, schema-cache propagation, crash recovery, network timeouts, real user flows, every delete/lock ordering, or every isolation level.
- Review abuse/rate limiting, payload validation, UUID generation, deletion/retention, schema migration history drift, client rollout and rollback; test authenticated E2E in an approved environment. Do not deploy the draft or claim server idempotency completed until these gates are met. No Supabase upgrade or paid branching is required by this prototype.

The [game9k-play Studio review log](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261213000000_studio_review_log.sql) uses cascaded history deletion and restricted access; the draft uses a separate key-only tombstone because cascade alone would allow a delayed retry to recreate a deleted submission. The different retention trade-off still requires explicit approval.

The draft now checks the existing submission column length/category/HTTPS-pattern constraints before reserving a request key or building a JSON payload. These mirror the database constraints, not the stricter browser URL and whitespace checks; HTTPS syntax does not verify safety or ownership. PostgreSQL `char_length` counts Unicode characters while browser string limits may count UTF-16 code units, so client/server boundary behavior needs deliberate compatibility testing. This is not rate limiting: valid, distinct keys can still consume storage. The [reference Studio profile validation](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js) informed checking validation and uncertainty handling, without copying its different profile rules.

### Experimental quota (not a production policy)

The draft tests a placeholder limit of 20 **new request keys per account per rolling 24 hours**, counting deleted submissions' tombstones; existing-key retries remain available at the limit. Per-owner transaction advisory locks serialize the count and insert, and the function rejects isolation levels other than READ COMMITTED to avoid a stale count after lock waits. A disposable PostgreSQL test exercises the twentieth/twenty-first race, retry at the limit, tombstone counting, rolling expiry, and fixed-snapshot rejection. A 64-bit advisory hash collision can serialize unrelated accounts; long transactions can hold the lock. Clock changes, resource cost, lock timeouts, operator controls, product limits and accessible error UX still require review. The proposed number is **not approved**. This does not limit legacy direct inserts, other accounts, or requests rejected before reservation, and is not general anti-abuse or rate limiting. Until an approved rollout covers all entry points, do not rely on it.

The [game9k-play profile update RPC](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261214000000_studio_edit_requires_review.sql) informed the use of server-side authorization and transaction serialization; its profile policy does not implement this quota.

The disposable PostgreSQL concurrency test also covers a same-key request waiting
behind an uncommitted reservation which then rolls back. The waiter may reserve
that key with its own payload; subsequent retries must match the payload that
actually committed. A key is therefore not a durable reservation until commit.
This test does not make client retries safe if the client loses the original
payload or key, and it does not change the production direct-insert path.

The local draft test checks that changing any of the six submitted fields,
including whitespace, conflicts with an existing request key. This exact-match
rule protects retries only when the caller retains the original payload; it is
not duplicate detection across different keys and has not been wired into UI.
