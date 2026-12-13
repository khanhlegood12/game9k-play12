# Studio request recovery — isolated experiments

**Not migrations. Do not deploy or connect these drafts to live Supabase or GitHub.** They depend on `studio_submission_details.sql`, which is itself incomplete and intentionally isolated. The actual Studio form and admin API do not use these files.

- `studio_submission_details_once.sql` experiments with binding a request UUID to the submitting owner and exact payload. Exact retries return the same submission; conflicting reuse fails. Deleting a submission redacts the payload while retaining a tombstone. The prototype includes a per-owner limit.
- `studio_submission_receipt_lookup.sql` exposes a bounded owner-only view of recent receipt IDs, titles and states, without descriptions or URLs. An empty or truncated list cannot establish that an earlier request failed: it may still be in flight, outside the window, or deleted.
- `studio_category_review_once.sql` records exact admin-review requests. A receipt is a **historical result**, not proof of current review, membership or authority to create a PR.
- `studio_category_claim_compat.sql` is a separate compatibility experiment: old claims still handle legacy submissions, while submissions with new details require a revision-fenced claim. A trigger serializes attaching details with legacy claims. Do not apply it together with a different claim-replacement experiment.
- `studio_publication_checkpoint.sql` checks admin membership and an exact claim snapshot inside one database transaction. Locks are released at commit; it cannot fence subsequent GitHub operations or authorize a merge.
- The `*-draft.js` retry, receipt and review helpers are local prototypes, not wired into the real form or API. The per-tab retry prototype stores private form data in browser storage and is unsuitable for production without a privacy, retention, XSS and sign-out policy.

Tests use fictional identities and local PGlite; optional concurrency tests use a disposable PostgreSQL bound only to a local socket. They cover lost responses, same-key conflicts, rollback, deletion, concurrent writes/review/claim, admin revocation and a simulated second-device receipt lookup. They do not prove PostgREST semantics, full security, cross-device duplicate prevention, durable browser storage or production compatibility.

Before any release, resolve existing migration-history drift, direct legacy inserts, mixed-version deployments and rollback, data retention/quotas, user-facing recovery and consent, route/category publication and the non-atomic boundary between database and GitHub. An isolated staging branch previously returned `entitlement_required`; the user ruled out upgrading or bypassing that limitation. No current file authorizes production deployment.
