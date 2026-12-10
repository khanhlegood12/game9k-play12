# Family progress: prototype and release gates

Status: **real family functionality is a database prototype only; not migrated, deployed, or available to users.** A publicly linked `/family/` screen provides a clearly labeled, in-memory fictional preview, not real family accounts or progress.
The SQL is deliberately in `supabase/drafts/`, not the migration directory. Do not
apply it to a live project without the design, privacy and security work below.

## Product decisions

- Initial audience is 13 and older. Self-declaration is not age verification,
  proof of guardianship, or a substitute for a jurisdiction-specific review.
- Opt in before recording account activity. Playing without progress remains possible.
- Participation is separate from verified completion: iframe game starts are
  not wins, completed games, active playtime, or evidence of learning. A start
  can award at most one participation point per game per UTC day, up to ten per
  day. The cumulative participation total is separate from detailed play-start
  history and is deleted when progress is disabled. No completion points are implemented: no trusted completion integration
  has yet been identified. Rewards are not money, investments or benefits.
  Each opt-in creates an epoch; the draft start RPC checks the expected account
  against `auth.uid()` and requires the current epoch after locking the profile. A request queued before opt-out cannot record
  against a later opt-in, even if the same account re-enables progress.
- Either side may start pairing: a random, one-use bearer code expires in 24
  hours; the other signed-in participant must opt in and accept. Both parties
  explicitly confirm sharing in the prototype. A recipient can preview the
  sender's self-chosen nickname, declared role and expiry before accepting;
  a changed nickname or role requires a fresh preview. The code is a secret and
  must not be placed in a URL, analytics, server logs or browser storage. Pairing
  initially shares starts with the linked parent after explicit confirmation;
  the player can pause activity sharing per link without unlinking. A nickname,
  role and code do not verify identity, age, parenthood or legal consent. Unlinking deletes the link and suggestions
  and invalidates outstanding invitations created by either participant.
- A linked parent can suggest games directly or gently. Both variants must be
  clearly identified to the player as a parent's suggestion, with no secret
  ranking, hidden monitoring, forced play, or unsolicited pressure. The player
  retains the choice to ignore or dismiss a suggestion. Dismissal suppresses
  that exact game across all of the player's family links until the player
  restores it or disables progress, and removes existing matching suggestions.
  Parents cannot read the suppression list, but may infer a dismissal from a
  missing or unavailable suggestion. Restoring does not automatically resend it.
  Duplicate pending suggestions do not bump their time or change presentation;
  a link can have at most 20 pending suggestions. This is not a complete
  anti-harassment or rate-limiting solution.
- Disabling progress deletes the user's stored starts, outgoing invitations,
  links and associated recommendations. The
  player's suppressions are deleted when that player disables progress, not
  when an individual link is removed, so an unwanted suggestion cannot be
  immediately resent by relinking. The draft retains a user-ID, random
  consent-version marker, and invitation issuance quota metadata after opt-out.
  The quota reveals that invitations were issued, but contains no codes, recipients,
  game activity, nickname or relationship. It is deleted when the account is deleted.
  This is still personal data and requires a lawful-basis, disclosure and retention
  review before deployment. No public leaderboard, screen capture, keystroke or in-game telemetry is intended.

## References considered

- [Gami.Fied](https://github.com/gami-fied/gami.fied): event/rule-based XP,
  idempotency and streaks. Server is AGPL-3.0; no code or dependency was copied.
- [Trophy UI](https://github.com/trophyso/ui): MIT gamification UI components.
  It depends on Tailwind/shadcn; no code or dependency was copied.
- [FamilyGuard](https://github.com/hamxa8769/familyguard): transparency and
  consent as design principles, not a vetted implementation for this project.
- [SafeGuardian consent RLS](https://github.com/karunakarmala/SafeGuardian/blob/9be9efde18f32a5cd0b0bed2eb79f389c037a6bd/supabase/migrations/20261104000200_secure_adult_live_location_sharing.sql):
  separately gates a linked parent's access on the adult owner's sharing choice.
  Its example concerns adult location data, which this project does **not** collect.
  No license was identified in the GitHub metadata; no code was copied.
- [family-app invitations](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql):
  uses confirmed-email matching for co-parent invitations. Our prototype instead
  uses bearer codes and does not identify the intended recipient; an email match
  alone would not prove parenthood. No license was identified; no code was copied.
- [Gami.Fied idempotency](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/idempotency.md):
  describes scoped event idempotency and payload mismatch handling. Our simpler
  draft only deduplicates a start per game and UTC day and does not verify game
  completion. No code was copied or package added.
- [FTC COPPA rule](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule): for services subject to it,
  under-13 collection has specific notice and verifiable parental-consent rules.
  Other countries and ages can have different requirements. This is not legal advice.

## Local visual demo

`FAMILY_PROGRESS_DEMO=1 npm run dev`, then open `/family-demo/`. This development route is
unavailable in production builds even with the flag set. The separate `/family/`
route links the same sample-only UI from the footer and makes its limitations
and the separate account page explicit. It does not enable the real feature. All points, activities, connections and suggestions are in-memory
examples; no login, game launch, invitation, database call or storage of family
information occurs. Switching between the player and parent views is simulated.
The demo is translated into 12 languages and is not an implementation of consent.
Players can dismiss and restore mock suggestions; the parent view shows a generic
unavailable message when a dismissed game is suggested and does not resend a
pending suggestion. These mock choices reset on reload. The three mock games do
not exercise the database's 20-per-link limit or multiple-parent behavior.
The link panel now simulates unlinking, both initiation orders, sender and
recipient checkboxes, acceptance, refusal, cancellation and expiry. Sample names
are fictional and no actual invitation code, account, timer or sharing exists.
Unlink now requires a separate in-memory confirmation in either role. The text
explains that the draft also revokes all pending invitations created by either
participant, even invitations intended for others; it removes link suggestions
but does not erase points, play history or the player's dismissed games. The
last two are still available in the mock state until reload, and information
already seen cannot be recalled. Cancel or switching roles dismisses the prompt;
a sample link revision invalidates old prompts on relink. The mock does not
issue or exercise actual SQL unlink challenges or cancellation. The two pairing
checkboxes describe the same player-to-linked-parent sharing scope, regardless
of which view starts the invitation. The player can simulate pausing/resuming activity sharing for the one
sample link after an explicit confirmation. The parent view hides the sample
activity while paused; suggestions and player points are unaffected. When
sharing is on, the sample parent sees the same fictional cumulative participation
points and next sample milestone as the player. When paused or unlinked, the
parent's mock score card and activity are absent from the DOM; suggestions remain
available when paused. Restoring sharing shows the current sample points again.
This client-side demonstration is not a security boundary; actual access depends
on server-side RLS and the player-only sharing controls in the undeployed draft. The
confirmation explains that resuming a real implementation would reveal retained
history and points and that already viewed information cannot be recalled.
Switching roles cancels a pending confirmation; mutual re-linking resets the
sample to sharing on. All changes remain in memory; this does not test RLS,
consent or real-time access. The sample participation card shows illustrative
milestones at 4, 10, 25 and 50 points, with a live announcement when the fake
start reaches 4. These thresholds are for UX testing only, not a production
scoring policy, reward, verified achievement or promise. The demo starts with
three fictional points and resets on reload; it does not inspect games, issue
points, read accounts or persist milestones. Participation means an unverified
start, never a win or game completion. Before real use the point/milestone
policy, opt-in, abuse limits, accessibility and privacy need review. No conclusions about age assurance, identity or legal consent can be
drawn from these interactions.

## What the isolated prototype covers

`supabase/drafts/family_progress.sql` defines opt-in rows, bounded participation
starts and cumulative totals, a restricted game registry, hashed invitation
codes, relationships and explicit recommendations. The service-only registry
snapshot RPC rejects malformed, duplicate, empty and stale snapshots atomically;
it records a commit SHA but does not verify it or fetch production itself.
`lib/progress-catalog-sync.js` is an isolated, dependency-injected orchestration
prototype: it compares two independently supplied catalog URL sets and checks
provider-shaped deployment metadata both before and after the comparison, then
calls an injected snapshot writer. **The service writer is not implemented; the
prototype itself does not establish provenance.**
Read-only adapters now exist in `lib/progress-catalog-readers.js`, but are not
wired to a job or service writer. Their automated tests use mock HTTP responses;
nothing is scheduled or connected to the production database. The new `/api/progress-catalog-manifest/` exposes only
unique URLs already in the public game catalog and frozen build metadata. It
returns 503 rather than an empty catalog if metadata or data is invalid. It does
not expose account, submission or progress data, and sets `no-store`. It has
been exercised only locally with mock build metadata; its live availability is
not confirmed. Its metadata is self-reported by the build and cannot authenticate
itself. The existing publication manifest remains per-submission.
Detailed activity older than
90 days is hidden by RLS; the service-only purge function must be scheduled to
actually delete it. No scheduler is installed yet.
RLS limits reads to owners and linked participants; writes go through RPCs.
`tests/family-progress.test.js` applies the draft only in isolated PGlite and
checks basic owner/stranger access, unknown game IDs, duplicate and daily caps,
both pairing orders, one-use/cancelled/expired codes, recommendations and
player-controlled suppression across multiple parents, unlink,
opt-out deletion, service-only purge, snapshot validation and stale snapshots.
An isolated test synchronizes all current game keys and records a start for a
game without an original ID. Preview and acceptance check the current nickname,
role, expiry and explicit sharing confirmation; linked participants can view
only the other participant’s nickname and role. A service-only expiry cleanup
primitive exists, but no cleanup scheduler is installed. Profile locks are
ordered in the draft. A separate optional real PostgreSQL test exercises several
concurrent sessions; it is not a complete race or security audit. `lib/progress-game-key.js` computes exact
URL SHA-256 keys and deduplicated registry payloads: 111 catalog entries lack
an ID, so the existing `id` field alone cannot identify every game. The hash is
not secret. URL changes create a new key; resolving that requires a deliberate
identity migration plan; changing a URL also changes the suppression key and
can allow the renamed game to be suggested again until identity is reconciled.

## Blocking work before applying or enabling

1. Implement the real 12-language UI (the visual demo is not integrated), including clear opt-in, 13+ declaration,
   informed sharing consent, invitation role and expiry, confirmation of both
   participants, revocation, deletion, and accessible parent/player dashboards.
   Test switching users and invitation acceptance after either account is created.
   Explain that nicknames are unverified and ask users to verify the sender out
   of band. Confirm both the proposed role and data-sharing scope explicitly.
2. Confirm and publish a retention period (the draft proposes 90 days); install,
   monitor and test automated service-only purges for activity and expired invitation
   hashes rather than retaining them indefinitely. Assess lawful basis, age
   assurance, guardian verification where required, parental rights, account
   deletion, notices, and the embedded providers' data practices before release.
3. Implement and review secure, monitored adapters for the draft registry sync:
   independently authenticate the provider API's current alias/deployment and
   project, fetch the complete canonical production manifest without redirects or
   caching, and fetch the fixed repository's immutable commit and extract its
   catalog with the build parser. Pin expected origin/project/repository in
   trusted configuration; cap bodies and timeouts; never accept a browser-supplied
   origin, SHA, catalog or observation time. Capture observation start on a
   trusted, synchronized clock before any fetch. The complete catalog manifest is
   implemented but not verified live; the experimental provider reader has only
   mocked tests and is not wired to a job. Missing deployment system variables
   make the manifest return 503, including local builds and previews.
   Check the provider API semantics and deployment ID availability independently.
   Restrict service credentials, invoke only from a trusted job, and monitor
   failures, stale results and drift. The before/after check still leaves a race
   if an alias changes after the final check (or changes away and back); it is not
   an atomic binding between provider and database. Design reconciliation and
   fail-safe handling of those cases before release. A failed/timed-out RPC can
   have committed; inspect the stored snapshot before retrying or reporting it.
   Handle URL changes, failures, deployment races, clock skew, and suppression
   key migration. The database RPC validates structure/order, not authenticity;
   the draft accepts only active registry IDs but no registry sync is deployed. Even a registered game ID
   can be fabricated by an authenticated browser and cannot prove actual play.
   Rate-limit and abuse-test invitations and calls, and label participation as
   unverified. Restrict arbitrary direct RPC use as appropriate. No completion
   points should be introduced without an authenticated provider integration.
4. Threat-model and test simultaneous invite acceptance, unlink/opt-out races,
   RLS, multiple parents/players, expired and leaked codes, account deletion,
   brute-force attempts and privacy leakage. Review database locks and service
   role privileges independently; current isolated test is not a security audit.
5. Add realistic integration/browser tests with mocked providers and separate
   test accounts, without using a real child's account. Verify production only
   after deployment, consent/privacy review and explicit release approval.


### Optional real PostgreSQL concurrency test

Install local PostgreSQL binaries (tested with PostgreSQL 17.12), then run
`FAMILY_TEST_PG_BIN=/path/to/postgresql/bin node --test tests/family-progress-concurrency.test.js`.
The test initializes and destroys a fresh temporary cluster, listening only on a
private Unix socket. It does not connect to Supabase or an existing database.
The binaries must be trusted, executable by the current non-root user, and include
`initdb` and `pg_ctl`. The regular `npm test` skips this test when the variable
is absent. It observes actual lock waits for cancellation, competing acceptance,
changed preview, expiry, unlink, opt-out, the daily points cap, and both orderings of a suggestion
racing with dismissal. Other
interleavings, transaction isolation levels, load and operational behavior still
need review. A real concurrent PostgreSQL test also checks an old-epoch start
waiting through opt-out and re-enable. Invitation issuance and UTC participation day now use wall-clock time
after lock acquisition, not the potentially stale transaction-start timestamp;
a midnight rollover has not been simulated in this test.


### Public catalog manifest

The endpoint freezes `VERCEL_DEPLOYMENT_ID`, commit SHA, branch and environment
at build time; it accepts only a well-formed deployment ID, lowercase SHA, main
branch and production environment. Vercel documents that the deployment ID and
Git metadata require system environment variables to be available; their absence
must fail closed. The endpoint's claim is not proof of the current alias, project
or actual deployed source. A trusted verifier must independently check both the
provider and immutable source. Local integration tests used fictitious build
metadata, not a real Vercel deployment.

Reference: [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables).


### Experimental read-only catalog readers

`lib/progress-catalog-readers.js` fetches only the fixed canonical manifest and
three fixed public GitHub files at a validated full commit SHA. It rejects
redirects, unexpected media types, HTTP errors, oversized streamed bodies and
invalid UTF-8, with a timeout. It never fetches game URLs and does not expose a
network endpoint or use credentials. The reader compares the exact local and
remote catalog parser and build preparation scripts against reviewed SHA-256
pins before parsing. A change to either script deliberately stops sync until
reviewed and the pins are updated. GitHub rate limits or missing deployments
also fail closed. Checking those two scripts is not proof of the entire build
configuration, GitHub origin authentication beyond HTTPS, actual runtime
contents, current alias, or trusted deployment provenance.

Automated tests use mocked HTTP and a mocked provider. A read-only manual
`gh api` check matched all three files against the current Git commit; direct
Node fetch could not reach GitHub from the sandbox, so the actual adapter's
network path was not tested here. Live validation of the provider resolver, secure execution and
independent review remain mandatory before enabling the sync. The public
manifest returns only build claims; it must not be treated as an authority.


### Experimental Vercel resolver

`lib/progress-vercel-resolver.js` is an **unwired server-only prototype** using
Vercel's documented alias and deployment APIs. It checks the fixed alias, project,
team, repository ID, production target, promoted/ready state and matching Git
commit metadata. It rejects redirects, unexpected or oversized responses and
ambiguous metadata, and emits only a generic error. The token is accepted only
as an injected server-side secret and is never included in returned errors or
URLs; no secret is configured or requested here. Tests use fake HTTP responses.
No actual API call by this resolver has been performed; field availability,
permissions and alias semantics must be verified in a secure read-only test.
The checks can fail closed if Vercel changes its response or omits fields.
Even a successful before/after check cannot make the alias and database write
atomic: changes after the final check or an away-and-back change remain possible.
A secure writer, reconciliation strategy and security review are still needed.

References: [Vercel alias API](https://vercel.com/docs/rest-api/aliases/get-an-alias),
[Vercel deployment API](https://vercel.com/docs/rest-api/deployments/get-a-deployment-by-id-or-url).


### Experimental play-start coordinator

`lib/progress-play-dispatch.js` is not imported by the real catalog and has no
network, login, consent or storage implementation. It snapshots the local context,
launches synchronously, and only when the host explicitly returns literal `true`, asynchronously hashes the exact URL and conditionally requests an
unverified participation event. It requires a trusted context adapter that tracks
identity, consent and a monotonically changing revision, a change subscription,
and a sender bound to the original authenticated account. Changing context
before sending prevents the call; changing it in flight aborts the client request
and suppresses its success result. An abort cannot undo a request already
committed by the server. The draft SQL's opt-in epoch prevents requests from an
old opt-in recording after a later opt-in, but does not invalidate a request from
a still-valid old session merely because the browser switched accounts.

`lib/progress-start-sender.js` is an unwired adapter for a user-scoped Supabase
client; it sends only the key, captured user ID and epoch to the draft RPC. The
RPC rejects a different authenticated account even if it has a valid epoch.
Tests exercise the coordinator, sender and SQL together in isolated PGlite, plus
the actual Supabase client with a mocked transport. No live Supabase request was
made. Supplying a service-role client would bypass RLS and is forbidden; client
construction, session binding, opt-in state and subscription remain unimplemented.
The adapters must be independently reviewed before connecting this to `playGame`; the UI must not imply a start is verified gameplay or a
completion. The result statuses must be localized and explained without blocking
play; failure handling, authentication refresh, consent revocation and server
rate limits still need end-to-end tests. No telemetry or real play data is
collected by this helper.


### Experimental account/consent context

`lib/progress-context.js` is an unwired, in-memory context for a user-scoped
Supabase client. It invalidates synchronously on every auth event and defers the
network refresh outside the auth callback. It calls `getUser` and reads only the
verified user's own opt-in epoch; stale asynchronous responses cannot restore a
prior account. The context exposes a revision and invalidation subscription to
the play-start coordinator. It has no access to invitation or family data and
must never be given a service-role client.

Callers of future opt-in/out mutations must call `beginConsentChange` before the
RPC and release its returned function only after a confirmed result or successful
reconciliation fence. Refreshes
remain paused even if auth events occur during the mutation. If an RPC times out,
its result may be unknown: reconcile the database and explain the outcome rather
than claiming success. The cache does not observe consent changes on another
device; SQL verifies the epoch and authenticated account on each event. An abort
cannot reverse an already committed start. Mocked auth tests and an isolated
PGlite integration exercise this flow; actual Supabase auth, timing, client
lifecycle and security still require end-to-end review. It is not connected to
`playGame` or a production account.


### Consent mutation race: draft mitigation and remaining release blockers

The draft retains one minimal `user_id` and random `consent_version` marker per
account, even when progress is disabled. `game9k_prepare_progress_consent`
creates the marker if needed and returns the current version and progress epoch.
The future UI must obtain both **before** showing each confirmation and submit
the same captured values; it must not fetch a new version behind the user's back
and reuse an old confirmation. Both enable and disable lock the marker, validate
the captured account/version and rotate the version on success. An explicit
opt-out while already off also rotates the version, invalidating pending opt-ins.
Disable additionally checks the profile epoch before deleting activity and links.
A marker is not proof of age, identity, relationship, or legal consent.

An isolated PostgreSQL test covers a previously confirmed enable waiting behind
a successful opt-out. In the opposite order, an opt-out based on an older version
fails instead of pretending success; the user must be told and a fresh action
confirmed against reconciled state. Timeouts are ambiguous and can commit after a
client stops waiting. The draft `game9k_fence_progress_consent` serializes on the
same marker, rotates it, and returns the profile state seen under that lock. An
older request that committed first is reflected; one arriving after the fence
with an old version is rejected. A timeout of the fence itself is still ambiguous;
repeating it rotates the marker again and invalidates other pending confirmations.
The returned state is only a point-in-time observation and can change again.

`lib/progress-consent-actions.js` is an unwired user-scoped adapter: it pauses
tracking for a confirmed mutation and retains that pause when the result is
unknown; only a successful fence reconciliation releases it. A returned result
is tagged with the captured user ID. A future UI must recheck the active account
and revision before showing it and must never display one account's state in
another session. Tests simulate lost responses, the real Supabase RPC builder
with a mocked transport, and both PostgreSQL lock orderings; no live RPC or UI
is connected. Challenge freshness, double-click handling, cross-device UI and
real network failures still need end-to-end design and testing.

The marker itself is personal data, is created when consent preparation is called,
and remains until account deletion. Privacy/legal review of whether it may be
created before opt-in, its retention, disclosure and user rights is mandatory;
the existing opt-out copy must not say all account-related data disappears. The
SQL remains a draft and must not be applied to production. Invite, unlink and
other mutation account-switch and stale-intent semantics still need review.

### Invitation mutation account and opt-in epochs

The draft create and accept RPCs now require the caller's expected user ID and
progress epoch captured before the user confirms. They compare the user to the
server-authenticated account and check the epoch while holding the profile lock.
A request delayed across that user's opt-out and re-enable cannot issue or accept
an invitation for the new opt-in. The confirmation must be discarded on auth or
consent changes; tests that supply a current epoch inline exercise legacy behavior
only and are not an example of how to implement a confirmation UI. Isolated tests
cover account switches and PostgreSQL lock waits for both mutations.

Each opted-in profile also has a random `invitation_version`, deleted with that
profile. Creation requires the captured version and rotates it upon success.
Cancel-all requires the captured account, epoch and version, and rotates the
version even when no invitations remain. Unlink checks the account and epoch,
locks both profiles in consistent order, deletes their pending invitations and
rotates both versions. Thus delayed creates from before a successful cancel or
unlink are rejected. Conversely, when creation commits first, an older cancel
conflicts rather than deleting a newer invitation silently. A conflict needs a
fresh state and a new explicit confirmation, never an automatic retry with a
new version. Tests cover both lock orderings and both participants after unlink.

Unlink still invalidates **all** pending codes for both participants, not only
codes related to this link; the future confirmation must explicitly disclose
that consequence. `game9k_prepare_unlink_family` captures both private invitation
versions under ordered profile locks and issues a per-actor, per-link challenge.
The caller obtains the challenge before showing confirmation; unlink verifies it,
the captured account/epoch and both versions after locking. Creation, cancellation,
acceptance/reaffirmation or unlink affecting either participant after preparation
causes conflict instead of silently deleting newer invitations. Acceptance rotates
both participants' invitation versions, so other pending create/cancel/confirm
requests may also conflict. Refresh and explicitly confirm again, never reuse an
old confirmation. A new preparation replaces only the caller's previous challenge.
Challenges expire after ten minutes, are deleted with the link, and a service-only
purge exists for expired rows. Until purged they retain link and actor identifiers,
random tokens and version snapshots; the cleanup has no scheduler yet and needs
retention/privacy review. Only two challenge rows per link can exist.

No counterpart invitation count or version is returned directly, but a participant
can repeatedly prepare and test a challenge to infer that some counterpart state
changed; timeouts, expiry and unrelated updates make the signal ambiguous. Rate
limiting, disclosure and independent privacy/security review remain mandatory.
Opting out deletes links but does not rotate the other participant's invitation
version or cancel their other invitations. Preview now includes an opaque,
per-invitation nickname version. Every nickname
update rotates versions on pending invitations under the creator profile lock.
Acceptance checks the exact version shown before confirmation under the same
lock, so changing a nickname and changing it back invalidates the old preview.
It is per invitation to avoid exposing a stable cross-invitation profile marker.
The bearer still grants limited preview access, and neither the nickname nor its
version proves identity. The UI must capture the complete preview and account/
epoch before confirmation, never silently re-preview and reuse consent. A new
preview requires a new confirmation. Delivery failure of an issued bearer code, timeout
after acceptance or cancellation, and reconciliation remain ambiguous. Do not
wire this draft or deploy it until those races, privacy, authorization and
end-to-end UX have been reviewed and addressed.


### Recommendation mutation safeguards and remaining risks

The four draft recommendation mutations require the authenticated account and
opt-in epoch captured before the action. Parent operations lock both profiles in
user-ID order, as do unlink and acceptance; player operations lock their profile.
The exact link or recommendation is rechecked under those locks. Suppression has
a random per-row version visible only to the player. Restore must present the
version shown to the player, so a delayed restore cannot remove a later dismissal
of the same game. The marker is deleted with the suppression or opt-out, not a
permanent profile identifier. Tests cover account/epoch mismatches, competing
suggestions/dismissals and a queued restore against a newer dismissal.

Each link now has an independent random suggestion version. A parent captures
that link version, account and epoch before confirming a suggestion. Whenever a
player dismisses or restores a game, every existing link for that player rotates
its version under the player profile lock. Old requests therefore fail even if a
game was dismissed and restored before the request arrived. This deliberately
also invalidates pending suggestions for other games. A conflict must not be
silently retried with a new version; refresh and obtain a new confirmation.
Real PostgreSQL lock tests cover both request orderings, including dismiss and
restore in one transaction, and tests cover independently rotated multiple links.

**Privacy tradeoff / release blocker:** link participants can read their own
link's version. A parent who polls it can detect timing of a player's dismissal
or restoration, even though the token does not identify the game and differs per
link. Existing errors and disappearing recommendations can also reveal signals.
Do not describe this as hiding dismissal activity; mitigation, disclosure,
rate limits and an independent privacy review are required before deployment.
Failed/timed-out mutations remain ambiguous, and cross-device refresh,
confirmation, abuse/rate limiting and privacy remain unresolved. Future UI must
capture context and versions before the user acts; inline fresh-state queries in
tests are not a confirmation protocol. This remains unwired and must not be
applied to production.

### Nickname edits and uncertain outcomes

Each opted-in profile has an owner-visible `nickname_revision` (deleted with
the profile). A nickname edit requires the account, progress epoch and revision
captured when the edit was prepared. It atomically changes the name and revision,
and then rotates pending invitation preview versions; a stale edit changes
neither. Even writing the same nickname rotates the revision and preview versions.
The winning concurrent edit is not necessarily the most recent user intent; a
conflict must be explained and a fresh edit explicitly confirmed, not retried
silently. Real PostgreSQL tests cover both competing lock orders.

If an edit times out, reading the profile alone is not enough: the old request
could still arrive. The draft `game9k_fence_progress_nickname` verifies the same
account/epoch, serializes with edits and rotates the owner revision before
returning the observed name. If the old edit committed first, the fence observes
it; if the fence won first, that older edit is rejected. The fence itself can
time out; repeating it invalidates other in-flight nickname edits and the result
is only a point-in-time observation. It does not alter the nickname or invitation
preview versions. Before showing a result the future UI must recheck active
account and session revision. There is no integrated UI, network reconciliation
or production RPC. Privacy, cross-device interactions and genuine end-to-end
failure handling still require review.


The unlink challenge is not proof that a user saw or understood a confirmation.
A compromised/malicious client can call the RPC directly. The UI must describe
the broad revocation effects and obtain a new action after any conflict or
expiry. If unlink times out, it may have succeeded; reading an existing link
before a delayed unlink arrives does not settle the outcome. The draft
`game9k_fence_unlink_family` takes the same participant locks as unlink and
invalidates only the caller's pending challenge. If unlink committed first it
observes the exact link as unavailable; if the fence wins, the caller's old
unlink fails. An unavailable result also covers an unrelated or nonexistent
link and does **not** prove which action removed it or that invitations were
revoked. A linked result does not stop the other participant's own confirmed
unlink, opt-out, or subsequent changes. Relinking creates a new link ID. A fence
can itself time out; retrying it may cancel a later confirmation by the caller.
Always recheck account and session revision before displaying the observation.

The unwired `lib/family-unlink-actions.js` adapter requires an explicit captured
confirmation, treats errors and aborted responses as unknown, and only offers
fence reconciliation without automatic unlink retries. It returns the captured
account and link IDs so the future UI can reject responses from an old session.
No real Supabase network or UI has been connected. Isolated tests cover lost
responses and both PostgreSQL lock orderings. Tests that use inline preparation
for legacy flows must not be copied into production as a substitute for capturing
the challenge before user confirmation.

### Invitation creation/cancellation with ambiguous responses

The draft `game9k_fence_family_invites` verifies the caller's account and opt-in
epoch, locks that profile, rotates its invitation version and returns only the
number of unexpired, unused invitations at that instant. An older create/cancel
request that arrives after the fence conflicts; if it committed first the count
reflects the state under the lock. A recipient acceptance now also carries the
recipient invitation version, so the same fence invalidates that recipient's old
acceptance confirmations. Already issued codes remain valid until used, cancelled
or expired, and an acceptance by another participant may still occur later. The count does not prove whether a specific operation succeeded or who
consumed an invitation. The database stores hashes, not recoverable bearer codes;
a code lost with a create response cannot be fetched from this fence. A user
wishing to revoke all pending codes must see that consequence and explicitly
confirm a new cancellation against fresh state.

The fence itself may time out. Repeating it invalidates other pending create or
cancel confirmations and can cause either participant's prepared unlink to
conflict; it does not cancel invitations. It is a point-in-time observation, not
a guarantee of future state. The unwired `lib/family-invitation-actions.js`
adapter captures user-scoped state before confirmation, treats any unconfirmed
response as unknown and never automatically retries the original mutation. A
successful creation returns a bearer secret only to the caller: do not log it,
store it unnecessarily, put it in URLs or expose it to another account. The UI
must verify account/session revision before showing any result and request a new
confirmation after a conflict. Tests cover lost create/cancel responses, both
PostgreSQL lock orderings and mocked Supabase transport; no live RPC or interface
is connected. Privacy, real network errors, cross-device state, cleanup scheduling
and abuse/rate limits remain release blockers.


### Acceptance after an uncertain response

The acceptance RPC checks the recipient's captured invitation version while
holding both profiles in the same order as the invitation fence. After an
unknown result, a successful fence invalidates that recipient's old acceptance,
creation and cancellation confirmations; if acceptance committed first, the
fence waits for it. It may also invalidate prepared unlink confirmations. A UI
can subsequently refresh the verified account's own links, but the fence's
pending-code count does not tell whether a particular acceptance succeeded, and
nicknames are not verified identity or unique. Another device can change links
after the fence, so neither the refresh nor a timeout proves a permanent outcome.

The unwired `lib/family-accept-actions.js` captures the recipient account,
epoch/version and full invitation preview before confirmation; it submits those
exact values and never automatically retries. An ambiguous response exposes no
bearer code and offers only fencing before a user-scoped refresh; it does not
claim success. The caller must discard results after account, consent or session
revision changes. Isolated PGlite tests and real PostgreSQL lock-order tests
exercise a lost response and the fence, but there is no live RPC, production UI,
identity verification, privacy/security review or real-network end-to-end test.


### Player-controlled per-link activity sharing (draft)

A newly accepted link enables sharing **only in this draft's explicitly confirmed
pairing protocol**. Before any release, the confirmation must state that the
linked parent can see the player's last 90 days of recorded starts and cumulative
participation points, and must disclose the per-link pause control. The player
can pause or resume those two views for each linked parent. Only that player can
change the setting; the parent and unrelated accounts cannot. Pausing does not
stop recording or delete the player's progress, unlink accounts, hide nicknames,
block recommendations or remove recommendations already sent. Other linked
parents retain access according to their own link. Resuming exposes the retained
90-day history and cumulative total again, not just activity recorded afterward;
the UI must make this explicit before the player confirms.

Authenticated reads of starts and `game9k_family_score` check the setting;
parents see a generic unavailable score while paused. The link and its current
sharing state/version remain visible to both participants, so a parent can tell
that sharing was paused or resumed. Existing RLS, score RPC and player-only
controls are tested in isolated SQL against two parents. Previously delivered
information, screenshots, caches or already-running queries cannot be retracted;
long-lived transaction snapshots may still see older state. This is not covert
monitoring prevention or a complete privacy solution.

Each action checks the captured player account, opt-in epoch, link and sharing
version under ordered profile locks; success rotates that version, including a
pause while already paused. A competing change may win first, so an older pause
can conflict instead of winning automatically. The player must be told of any
conflict and explicitly reconfirm against fresh state. If a response is lost,
`game9k_fence_family_activity_sharing` rotates the version and observes the
current setting under the same locks, rejecting older in-flight changes; a fence
can also time out and repeating it may invalidate later confirmations. An
observed state can change again. A repeated acceptance of an existing link does
not turn sharing back on. `lib/family-activity-sharing-actions.js` is an unwired
user-scoped adapter that requires explicit confirmation, preserves unknown
outcomes and performs no automatic retry. Account/session revision checks remain
a UI responsibility.

The RLS controls, race ordering and lost response were exercised only in isolated
PGlite, real PostgreSQL and mock Supabase transport, not live Supabase or the
production UI. Legal/age and privacy review, rate limiting, disclosure,
accessibility, session/cache invalidation and real-network E2E are release gates.
No code from the referenced repositories was imported.

### Experimental bounded parent activity reader

`game9k_read_family_activity` is a draft, parent-only, account/epoch-bound read
of one link and its captured sharing version. Within one SQL statement it checks
that sharing remains enabled, then returns the cumulative participation score as
a decimal string and at most eight recent game keys with UTC dates, ordered by
date and key. It omits precise timestamps, names, account IDs, URLs and any
claim of completion. A changed link version, unlinked relationship, wrong role,
account or opt-in epoch fails closed. The version check prevents a delayed read
from silently using an old link state after pause and resume; it cannot retract a
query snapshot taken before a pause commits or data previously delivered.

This is a bounded adapter, **not** a global eight-record access restriction: the
existing draft RLS also permits an authorized parent to select up to the retained
90-day start history directly. It is not pagination, a production data contract,
or proof that a game was played to completion. The total is returned as a string
because PostgreSQL `bigint` may exceed JavaScript's exact integer range. Display
code must treat game keys as identifiers and avoid fabricating a title when a key
is absent from an independently verified catalog.

The unwired `lib/family-activity-reader.js` validates the limited response,
requires both a verified account context and synchronous local session/link
invalidation subscriptions, aborts pending requests on notifications and rejects
late responses if the context revision changed. It never caches, retries, uses a
service key or exposes provider error details. Its caller must recheck context,
selection and sharing state before rendering and clear displayed data immediately
on later invalidation. Those subscriptions do not themselves deliver other-device
changes: remote updates, disconnected clients, UI caches and in-flight snapshots
need an independently reviewed refresh/invalidation design. Isolated PGlite,
real PostgreSQL and mock Supabase tests cover bounded reads, other-user/epoch
rejection, pause/resume, 64-bit scores and a pre-commit MVCC read. The RPC and
adapter are not deployed or wired to the sample UI or production accounts.

### Experimental short-lived parent activity view

`lib/family-activity-view.js` is an **unwired prototype**, not a deployed feature. It performs a user-scoped RLS link read, validates the parent and sharing revision, then uses the bounded activity reader. It keeps the result only in memory for a short lease (10 seconds by default, configurable from 1 to 30 seconds, measured from request start), drops obsolete responses, and best-effort aborts pending requests. No local storage, polling, automatic refresh, or Supabase Realtime subscription is supplied. Session changes, link signals, lifecycle invalidation, lease expiry, invalid selection and disposal discard the selected link and visible data; select and authorize again before another read. Consumers must not persist or independently copy data, and must invalidate on page hide, disconnect, errors and resume, render fresh snapshots, and ensure stale DOM is removed. Browser timer throttling and sleeping can delay callbacks; `getSnapshot` checks the deadline but cannot itself update a sleeping or disconnected UI. Unmount/dispose cleanly. A monotonic clock is required.

This is **not immediate or guaranteed remote revocation**: a remote change with no delivered signal may remain visible through the lease, an in-flight database statement can see an earlier MVCC snapshot, a user can retain data already seen, and RLS still controls database access independently of this view. The isolated PGlite test exercises the actual draft SQL/RLS and simulates a missed event; it is not a cross-device, browser lifecycle or real Realtime test. Privacy/security review, integration and reliable operational design remain release blockers.

Research (ideas only, no copied code): [Supabase Postgres Changes docs](https://github.com/supabase/supabase/blob/9140cc71a49e5d90fd83ce740655bb5c661ec2ff/apps/docs/content/guides/realtime/postgres-changes.mdx) describe RLS and DELETE limitations; [Realtime authorization docs](https://github.com/supabase/supabase/blob/9140cc71a49e5d90fd83ce740655bb5c661ec2ff/apps/docs/content/guides/realtime/authorization.mdx) describe cached authorization. [RealtimeChannel source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/realtime-js/src/RealtimeChannel.ts) exposes error/timeout/closed states and notes that default SUBSCRIBED can precede an active postgres changes stream. [Realtime issue 2459](https://github.com/supabase/realtime/issues/2459) reports silent lost subscriptions, with [proposed fix 2460](https://github.com/supabase/realtime/pull/2460) open when checked. Events are hints for invalidation, never proof of continued authorization or sole enforcement of revocation.

#### Browser lifecycle adapter (experimental)

`lib/family-activity-browser-view.js` owns the short-lived view and accepts explicit browser window/document/navigator dependencies. It listens for visibility changes, pagehide/pageshow (including back-forward cache restoration), freeze/resume and offline/online; every event clears the selection and pending/visible data, with no automatic re-fetch. A caller must explicitly select the link and re-read after the page is visible again. Calls made while hidden, frozen, page-hidden or known offline fail closed. A snapshot read also checks current visibility and `navigator.onLine`; listeners are removed on disposal and setup failure. Tests simulate browser events and delayed RPC responses; they are not a real-browser, cross-device or Supabase Realtime test. UI integration must render from the subscription and snapshot and must not retain a separate copy.

These signals are advisory: `navigator.onLine` can be wrong, events can be delayed or absent, and a hide/restore cycle entirely missed by the adapter cannot be reconstructed. A suspended browser may continue to show a previously painted frame until it executes again. This adapter does not detect silent remote revocation or subscription failure: a future realtime integration must explicitly invalidate on errors/disconnection, still reauthorize against SQL, and must not treat connection status as proof of access. The lease and other release/privacy limitations above still apply.

Research, concepts only (no code copied): [SWR's web lifecycle preset](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/_internal/utils/web-preset.ts) uses visibility and connectivity events and warns that `navigator.onLine` is unreliable; [TanStack Query focus manager](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/packages/query-core/src/focusManager.ts) illustrates lifecycle listener cleanup. Their cache revalidation policies are not privacy or revocation guarantees.

#### Realtime link hints (experimental, not connected)

`lib/family-link-realtime-hints.js` is an optional, **unwired** monitor for one already-authorized link, using a user-scoped client and a unique, non-sensitive caller-supplied channel topic. It subscribes to filtered `UPDATE` events for that link only; it ignores event payloads and uses them solely to invalidate the activity view. Selection is blocked until `SUBSCRIBED`, repeated join statuses invalidate prior data, and `CHANNEL_ERROR`, `TIMED_OUT` and `CLOSED` invalidate and permanently close this monitor. The caller must dispose it on auth change, lifecycle suspension, link selection change and unmount, create a fresh monitor when appropriate, and perform the normal RLS/SQL read after selecting again. No retry or background refresh is implemented. The observer reports readiness only as a transport hint, not authorization.

The binding requests `postgres_changes_options.wait: true`, which current [Supabase client source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/realtime-js/src/RealtimeChannel.ts) says delays SUBSCRIBED until the server confirms the changes subscription; availability must be verified against the deployed Realtime server. The [client's removal API](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/supabase-js/src/SupabaseClient.ts) motivated explicit cleanup. Mock tests and the installed client builder test do not establish live delivery or cleanup. The family table is not enabled in a production Realtime publication by this change.

**Release blockers:** DELETE is intentionally not subscribed because Supabase documents that DELETE cannot be filtered and has different RLS behavior; unlink therefore may not generate any hint. UPDATE may also be missed or become invisible under RLS, including silent subscription loss. The server may send row payloads even though this adapter discards them, so publication settings, columns, replica identity, RLS, traffic and privacy require review and live tests before any use. A short lease, DB authorization, lifecycle handling and all earlier caveats remain necessary; no event channel can revoke information already delivered.

#### Sample recommendation preview

The development-only in-memory demo now shows parents a preview of the selected direct or gentle sample wording and shows the same wording to the simulated player. Both styles explicitly attribute the suggestion to a parent; the gentle wording avoids pressure, and the player can still dismiss it. Copy is available in all 12 demo languages. These are fixed examples, not messages from real accounts, personalized persuasion, a recommendation algorithm, or a way to launch a game. No content or selection is persisted; the existing draft SQL and privacy/release blockers are unchanged.

#### Sample starts and parent activity consistency

The development-only demo now allows one simulated start for each of three named examples. Each adds one illustrative point to the initial three example points and appears in the simulated parent's session activity only while sharing is enabled and the link exists. Re-selecting a previously simulated game cannot add another point. The initial three points have no fabricated activity records; the UI explicitly explains the baseline and the session-only list in all 12 languages. The demo has no clock, UTC rollover, real game launch, verification, persistence, or actual daily-cap enforcement; the ten-per-day rule remains a draft SQL behavior, not proven by this three-game simulation.

Research: [Gami.Fied's event dashboard](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/dashboard/src/components/features/events/events-view.tsx) separates an empty event view from recorded events; its [idempotency documentation](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/idempotency.md) discusses preventing duplicate awards. These informed the demo's truthful empty state and duplicate guard; no source code was copied and this local demo is not a replacement for server-side idempotency or authorization.

### Experimental recommendation uncertainty fence

The draft adds parent-only `game9k_fence_family_suggestions` and the unwired user-scoped `lib/family-recommend-actions.js` adapter. Before confirmation, a caller must capture the verified account, opt-in epoch, link and suggestion version, game ID and presentation from authorized sources; it must cancel on account/context changes. A successful recommendation RPC means the request was processed, **not necessarily created**: an identical pending game can be a no-op. On timeout, abort or malformed response the outcome is unknown and the adapter does not automatically retry. Reconciliation serializes on the same ordered profile locks and rotates the link's suggestion version, blocking delayed requests using the old version. It returns only whether that link was still available to this parent at that moment, not whether the uncertain recommendation was created or remains visible. Read fresh authorized state and obtain a new confirmation before any new action; do not infer that false identifies why the link is unavailable. If reconciliation fails, the outcome stays unknown.

A fence invalidates **all** outstanding recommendation confirmations using that link version, including other games and other parent sessions for that same link. A prior recommendation that committed remains, while subsequent dismissal, unlink or other actions can change state immediately after the fence. This parent suggestion fence does **not** cover dismiss, restore or remove requests. See the separate player restore fence below; dismissal is now addressed by the separate player fence below; parent removal is now addressed separately below. It does not fix the documented suggestion-version timing leak, rate limiting, remote invalidation, privacy or lifecycle blockers. The SQL is a draft, not deployed; adapter is not wired to production. Isolated PGlite tests exercise RLS/permissions and a lost response; real PostgreSQL lock tests exercise both orderings. Mocked transport is not real Supabase E2E.

Research: [Gami.Fied event ingestion](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/api/src/services/event-ingestion.ts) compares a repeated idempotency key with the original request and resolves database uniqueness conflicts, illustrating why ambiguous delivery needs deliberate server-side handling. Its server is AGPL-3.0; no code was copied. This version-fence design is not an idempotency key and cannot prove an individual outcome.

### Experimental player restore uncertainty fence

The draft `game9k_fence_suppressed_game` serializes on the player's own profile and rotates only that player's per-game suppression version if the row still exists. It does not restore the game or change other games. The unwired `family-restore-actions` adapter requires captured RLS-visible account, epoch, game and suppression version plus confirmation. On an aborted, failed or malformed response it reports unknown and never silently retries; reconciliation returns a point-in-time observation of whether this player's game is suppressed, after fencing any older restore. It does not prove which action caused that state and can immediately become stale. Repeated/concurrent fences invalidate other outstanding restore confirmations for that same game, so the caller must refresh and obtain new confirmation. If fencing fails, uncertainty remains.

Isolated SQL tests check own-account visibility, wrong accounts/epochs, anonymous privilege and a lost committed response; real PostgreSQL tests exercise both lock orderings. The game may be suppressed again by a later dismissal and old tokens remain invalid. The restore fence does **not** cover dismissal or parent removal (see the separate fences below), the existing parent-visible suggestion-version timing leak, abuse limits, lifecycle or production privacy review. This remains a draft and an unwired prototype; no SQL or real account UI has been deployed.

Research: [TanStack Query mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) notes that asynchronous mutations can complete in a different order and that mutation retry can be configured. [Supabase PostgREST builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestBuilder.ts) documents default retries only for idempotent GET/HEAD/OPTIONS; neither an abort nor an error proves that a mutation was rolled back. No source code was copied.

### Experimental player dismissal uncertainty fence

The draft adds an opaque `dismiss_version` to the player's own RLS-protected profile. Before a dismissal, capture the verified account, epoch, exact recommendation and this token; the draft dismissal RPC requires the token and rotates it after success. `game9k_fence_dismiss_recommendation` locks the same player profile, rotates the token and reports only whether the exact recommendation is currently visible to that player. The unwired `family-dismiss-actions` adapter requires a fresh explicit user action, returns unknown on an ambiguous response and does not automatically retry. A successful fence invalidates **all** previously captured dismissal confirmations for that player, including other games and sessions. Refresh and obtain a new action before attempting another dismissal. A false observation can mean dismissal, removal, unlink or another change; it does not prove which occurred or whether the game is currently suppressed. If the fence fails, the result remains unknown.

The new profile token is owner-visible, not included in the participant-visible link, and is deleted when progress is disabled. Fencing alone does not rotate link suggestion versions or alter suggestions. Actual dismissal still removes the game's suggestions across linked parents, creates suppression and rotates link suggestion versions; those existing parent-observable effects and timing privacy concerns remain. Cross-device UX, abuse controls, legal/privacy review and deployment remain open. Tests use isolated RLS and actual PostgreSQL lock waits; the adapter is not wired to a real UI or deployed database.

Research (no copied code): [TanStack Query mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) describes out-of-order completion and configurable retries, and [Gami.Fied's event idempotency](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/idempotency.md) illustrates server-side duplicate handling. This token fence is not an idempotency key and cannot establish an individual request's outcome.

### Experimental parent removal uncertainty fence

The draft adds `removal_version` to the parent's own RLS-protected profile. A removal requires the captured parent account, epoch, exact recommendation and version; after success it rotates the token. The unwired `family-remove-actions` adapter does not silently retry ambiguous results. Its fence rotates the token under the same parent profile lock, invalidating all previously captured removal confirmations for that parent, including other recommendations and sessions. It reports whether this exact recommendation is visible to the parent at that point, not which action removed it; refresh and obtain a new action before trying again. If the fence fails, the outcome remains unknown. Opting out deletes the profile token. The fence itself does not remove a suggestion or reveal another account's private profile.

Removal still locks both profiles in user-ID order and rechecks the link and recommendation. The fence locks only the parent profile: a concurrent player dismissal can be uncommitted when its availability read sees an older MVCC snapshot. A true result is not a promise the suggestion remains available; a false result can reflect dismissal, unlink, removal or another cause. Tests exercise both fence/removal lock orderings, this MVCC scenario, own-profile RLS and account/epoch checks. SQL, adapter and mocks remain unwired and undeployed. Existing privacy, timing, abuse controls, account lifecycle and real-network integration reviews remain release blockers.

Research: [TanStack Query's mutation implementation](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/packages/query-core/src/mutation.ts) can resume queued mutations with earlier variables, illustrating why delayed operations and explicit context invalidation matter; no code was copied, and this version fence is not a universal retry or idempotency mechanism.

### Sample parent withdrawal

The development-only family demo now lists its current sample suggestions in the simulated parent view and offers an explicit, cancellable withdrawal confirmation. The simulated player no longer sees a withdrawn item; withdrawal alone does not suppress a game, reverse a player's dismissal, or recall information already seen. A local list revision rejects stale confirmations after additions, dismissals, withdrawal or unlink, and role changes clear the prompt. The list is not a reliable signal of why a suggestion disappeared. All copy is available in 12 languages, and keyboard focus moves to the confirmation and back to the list heading. This is local React state only, not the draft RPC adapter, a real account action, delivery, authorization or production feature.

Research: [Gami.Fied's confirmation component](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/dashboard/src/components/ui/confirm.tsx) illustrates explicit confirmation and cancellation for destructive actions; [TanStack Query's optimistic update guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/optimistic-updates.md) distinguishes pending/error state from confirmed server data. No code was copied. This demo has no network state; a real UI must handle unknown outcomes with the separately documented fence, account invalidation and privacy review rather than simply copying this reducer.

### Isolated family recommendation lifecycle

`tests/family-recommendation-lifecycle-integration.test.js` exercises the draft across two simulated authenticated accounts: invitation and acceptance adapters, parent suggestion, player dismissal and restoration, and parent withdrawal. The test uses the installed Supabase client request builders and the actual unwired adapters against isolated PGlite SQL/RLS via a strict in-process transport allowlist. It deliberately returns an HTTP 503 **after** each of the four mutations commits, checks unknown/fence behavior, rejects another account, verifies a stale pre-dismissal recommendation remains rejected even after restore, and checks that an unrelated account cannot see the recommendation. It also asserts no automatic recommendation retry. The simulated transport maps SQL `void` to an empty HTTP 204 response; the installed builder converts that to `data: null`.

Research: [PostgREST's RPC tests](https://github.com/PostgREST/postgrest/blob/d4b0a584a65c9bbae7370c2b297dc11de8ada70a/test/spec/Feature/Query/RpcSpec.hs) explicitly test 204 and an empty response for `void`. [Gami.Fied's event infrastructure tests](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/api/src/__tests__/event-infrastructure.test.ts) demonstrate exercising related steps as a lifecycle. Ideas only; no code copied. This test does not run a real PostgREST server, Google authentication, Supabase Realtime, browsers, cross-device traffic or production infrastructure. It does not resolve the existing privacy/timing, abuse, UI, consent and release blockers, and its simulated auth identifiers do not verify real users.

### Bounded history retention primitive (draft only)

The draft now includes service-role-only `game9k_purge_old_play_starts_batch(p_before, p_limit)`, which deletes at most 1–1,000 old history rows per transaction using an indexed oldest-first selection and `FOR UPDATE SKIP LOCKED`. The cutoff cannot be newer than the current UTC date minus 90 days; deletion is strictly **before** the cutoff, so the cutoff date itself is retained. The function returns only a count, never user/game identifiers, and does not change cumulative participation points. A transaction rollback restores its batch. Isolated RLS tests cover permissions, bounds, cutoff, score and rollback; a real PostgreSQL multi-session test verifies locked rows are skipped.

**Important:** a zero count does not prove the backlog is empty, since eligible rows may be locked or new historical data could appear later. A future trusted scheduler must revisit batches, handle uncertain commits and retries, monitor backlog and failures independently, use bounded work/timeouts and appropriate isolation, and protect service credentials. The older unbounded draft purge remains present for compatibility in tests, not recommended as the production scheduling path. No scheduler, service credential, new migration or deletion of production data is provided. Retention period, backups, deletion/erasure policy, legal basis, privacy review and monitoring remain release blockers.

Research (no copied code): [Gami.Fied's demo cleanup](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/worker/src/demo-cleanup.ts) uses recurring bounded cleanup and catches up after interruptions; its [retention policy](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/data-retention.md) distinguishes event deletion from points and notes backups. [PostgreSQL SELECT documentation](https://github.com/postgres/postgres/blob/cfd973719ba0a7d7d7679364ab91a5ab4079c402/doc/src/sgml/ref/select.sgml) warns that SKIP LOCKED yields an inconsistent view; it is an operational batching tool, not evidence of completion.

### Bounded expired invitation cleanup (draft only)

The draft now provides `game9k_purge_expired_family_invites_batch(p_limit)`, callable only by `service_role`, with an expiry index and a limit of 1–1,000 rows. It captures one server-side cutoff per call, deletes only invitations expired at that cutoff, skips locked rows, and returns a count without codes, hashes, users or invitation IDs. Unexpired invitations—including already-used ones—are not purged by this function; they expire normally. Creating another invitation also has its own existing cleanup behavior. A rollback restores the selected batch.

Tests use isolated PGlite/RLS to verify bounds, privilege, rollback and an unexpired invitation that can still be previewed and accepted; real PostgreSQL tests cover a locked expired row and show that a zero count does not prove the backlog is empty. No scheduler or cleanup monitoring has been implemented and no production SQL/data was touched. A future trusted job must revisit skipped rows, bound runtime, handle lost responses safely, monitor failures and backlog, and protect credentials. The old unbounded draft function remains for existing tests, not as the recommended scheduling path. Privacy, rate limiting, backups, retention and legal review remain release blockers.

Research (ideas only, no copied code): [Supabase Auth's cleanup implementation](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) uses limited `FOR UPDATE SKIP LOCKED` passes and tracks affected rows; its [cleanup index migration](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/migrations/20230508135423_add_cleanup_indexes.up.sql) illustrates supporting indexes. As with the history primitive, skipped locks and uncertainty mean a count of zero is not a completeness guarantee.

### Experimental bounded retention pass

`lib/family-retention-pass.js` is a dependency-injected **server-side prototype**, not a scheduler or API route. A trusted caller selects a draft history, invitation or unlink-challenge batch RPC, supplies a service-scoped client, an abort signal and bounded batch/time budgets. For history the helper computes one UTC cutoff from the server clock and does not accept a caller-provided cutoff; the SQL independently rejects a cutoff newer than 90 days. The pass makes at most 20 calls of at most 1,000 rows each, stops on a zero response without claiming the backlog is empty, and never retries an uncertain batch inside the pass. It reports only aggregate confirmed counts and a stop reason (`zero`, `batch_limit`, `stopped`, or `unknown`). Counts are lower bounds, not proof of total deletion. After dispatch, timeout, abort, transport failure or malformed reply is `unknown` because the database may have committed. A timeout bounds the helper's wait even if the transport ignores abort; it cannot cancel or roll back work already running in the database.

Mock tests and an isolated PGlite service-role test using the installed Supabase request builder cover the fixed cutoff, budgets, skipped work and a simulated post-commit 503. No production client, job, lock, SQL migration, credential or scheduling has been configured; the server-side guard is not a substitute for authorization or a deployment boundary. Before use, a trusted scheduler must authenticate and authorize access, keep service keys server-only, establish distributed coordination and DB-side execution limits, monitor and retry whole passes under an explicit policy, verify UTC clock health, measure backlog without falsely equating `zero` with completion, and obtain legal/privacy approval. Concurrent jobs and later inserts may still require more passes; backups and deletion guarantees remain unresolved.

Research (no code copied): [Supabase Auth cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) documents small passes, timeout considerations and metrics; [Gami.Fied's cleanup worker](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/worker/src/demo-cleanup.ts) demonstrates bounded recurring work and coordination. This helper deliberately does not adopt either system's scheduler or claim their operational guarantees.

### Experimental retention backlog observation

The draft `game9k_retention_backlog()` provides service-role-only aggregate history, expired-invitation and expired unlink-confirmation challenge counts, capped at 1,000 per category, with an explicit flag when the actual count exceeded that cap. It captures server time once and reads all three categories in one SQL statement without taking row locks, so a committed expired row held by another transaction can still be counted even when a SKIP LOCKED purge returns zero. It never returns account IDs, game IDs, invitation IDs or hashes. The unwired server-side `family-retention-backlog` reader validates the exact response, bounds its own wait, and returns unavailable rather than stale/malformed data on failure. Aggregate counts are still sensitive operational data and must not be exposed to users or logged without review.

This is a **point-in-time MVCC observation**, not a deletion certificate: concurrent inserts, transactions, expiry, backups and repeatable-read snapshots can make it stale immediately; `zero` does not mean all copies have been erased. The fixed cap limits returned counts, **not database execution time or scan work**. A future job needs server-side statement limits, protected service credentials, monitoring, rate limits and privacy/retention review. No SQL migration, live monitoring, API route or scheduler has been deployed. Tests cover capped/uncapped results, permissions, the real Supabase request builder with isolated SQL, invalid replies, timeouts and real PostgreSQL locked-row behavior.

Research (no code copied): [Supabase Auth cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) records aggregate affected-row metrics and emphasizes bounded work; [PostgreSQL SELECT docs](https://github.com/postgres/postgres/blob/cfd973719ba0a7d7d7679364ab91a5ab4079c402/doc/src/sgml/ref/select.sgml) explain the inconsistent view from SKIP LOCKED. The observation deliberately does not equate a purge's zero count with a clear backlog.

The observation now includes `cutoff_at` (the server UTC clock sample used for invitation expiry) and `history_before` (the exclusive UTC play-date cutoff, 90 days before the sampled UTC date). The reader validates their format and relationship. **These are cutoff metadata, not an MVCC snapshot timestamp or a guarantee that the observation is fresh**: an existing repeatable-read transaction can retain an older snapshot even as the cutoff clock advances, and a new eligible row can commit after a zero result. In real PostgreSQL tests both cases occur. A separate test holds an exclusive table lock: SKIP LOCKED does not bypass it, and an externally configured database statement timeout cancels the waiting test statement. The existing JavaScript timeout does not configure a database timeout or establish rollback. Before any deployment, require a separately reviewed database-side timeout policy and transaction management; no production configuration is changed here.

Research: [PostgreSQL SELECT source documentation](https://github.com/postgres/postgres/blob/cfd973719ba0a7d7d7679364ab91a5ab4079c402/doc/src/sgml/ref/select.sgml) distinguishes row locks skipped by `SKIP LOCKED` from ordinary table-lock acquisition. [Supabase Auth cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) also describes execution/acquisition timeouts for cleanup. No external code was copied.

### Expired unlink-confirmation challenge batches

The draft `game9k_purge_expired_unlink_challenges_batch(p_limit)` removes at most 1–1,000 expired private challenge rows, using one server-clock expiry cutoff, expiry/key ordering, and `FOR UPDATE SKIP LOCKED`. An expiry index supports that ordering. Only `service_role` can execute it; the previous unbounded function is retained for compatibility, not recommended for scheduling. The experimental `runFamilyRetentionPass` accepts `unlink_challenges` with the same bounded calls and uncertain-outcome semantics as the other passes. A zero batch can reflect locks, not an empty queue. The backlog observation also includes unlink challenges as described below.

Isolated tests cover permissions, invalid limits, rollback, survival and use of an unexpired confirmation, and a simulated lost response after a committed deletion. Real PostgreSQL sessions also test both orderings: a locked challenge being renewed is skipped and retained; a preparation waiting on a prior purge creates a fresh usable token after the purge commits. These are tests, not a guarantee that all races, clock issues or operational workloads have been covered. Table locks and execution time remain unbounded without separately configured database limits. No scheduler, migration, production credentials or production cleanup is provided.

Research (no code copied): [Supabase Auth cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) uses limited, lock-skipping cleanup of expired authentication challenges; its [cleanup indexes](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/migrations/20230508135423_add_cleanup_indexes.up.sql) illustrate indexing cleanup timestamps. Our challenge table and authorization rules differ.


### Unlink-confirmation backlog observation

The draft aggregate now includes `unlink_challenges_at_least` and `unlink_challenges_capped`, counting only challenges whose expiry is no later than the same server cutoff used for invitations. As with the other categories, 1,000 is the maximum reported count; a true cap flag means the query saw at least 1,001. An exact 1,000 has a false flag. The strict server-side reader requires both fields and rejects old or malformed responses rather than treating a missing category as empty. There are no challenge IDs, tokens or user identities in the response. The expanded contract remains experimental and is **not backward-compatible** with the previous draft reader/SQL shape; deploy and update them together only after review.

Isolated tests verify service-only access, 0/1/1,000/1,001 boundaries, valid/live challenge preservation and the installed Supabase builder via simulated transport. Real PostgreSQL tests verify that a locked expired challenge can be counted while a purge skips it, and an uncommitted deletion can still be visible in another session. All counts are MVCC observations, not proof of global deletion; cutoff timestamps are not snapshot freshness certificates. The read cap does not bound query cost, table-lock wait, or execution time; timeout, scheduler, production monitoring and privacy review are still required. No production data or configuration has been changed.

Reference: [Supabase Auth's cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) records aggregate cleanup metrics; [PostgreSQL's MVCC documentation](https://github.com/postgres/postgres/blob/cfd973719ba0a7d7d7679364ab91a5ab4079c402/doc/src/sgml/mvcc.sgml) describes transaction snapshots. Neither implementation was copied.

### Demo invitation revision safety

The development-only invitation reducer now maintains an in-memory invitation revision. Create, accept, decline, cancel and simulated expiry require the revision captured by the rendered action; successful changes and unlink increment it. Delayed/duplicate actions from a cancelled, declined, expired, replaced or previously accepted sample invitation therefore cannot affect a later invitation in this one mounted demo session. Tests exercise both sender roles and all three terminal outcomes. Switching roles still clears the sharing checkbox; this revision is not a real invitation ID, cross-tab coordination, authentication or a replacement for server-side fencing. The demo still uses no real accounts, network, storage or timer.

Research (no code copied): [family-app's invitation migration](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql) checks availability and locks invitation rows on acceptance; [TanStack Query mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) notes asynchronous completion can differ from invocation order. The synchronous demo revision is deliberately not equivalent to either system's server guarantees.

### Isolated opt-out versus play lifecycle

An additional integration test exercises the existing unwired consent/context/play adapters through installed Supabase request builders and an allowlisted simulated HTTP transport backed by isolated PGlite SQL and RLS. It enables progress, records a start and a duplicate, delays a second start's response until after a committed opt-out whose response was lost, keeps tracking locally paused through a failed fence, reconciles, then re-enables with a new epoch. It verifies that aborting the delayed response does not imply that the start had not committed; opt-out removes the isolated profile and play rows; the stale old epoch cannot write to the new profile. The test uses simulated authentication and does not connect to Supabase or prove deployed behavior. `cancelled` suppresses the local result, not a guarantee of rollback.

A real local PostgreSQL multi-session test also covers the opposite lock ordering: the start holds the profile row first, opt-out waits, and after the start commits opt-out removes its history and aggregate profile. Existing tests cover opt-out/re-enable winning first. All statements remain draft-only. Erasing the draft tables is not proof of erasure from backups, logs, replicas or data already seen by another person; privacy and retention review remain release blockers.

Research (no code copied): [Gami.Fied's event ingestion](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/api/src/services/event-ingestion.ts) illustrates transactional ingestion and explicit duplicate handling, while [TanStack Query's mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) warns completion order may differ from invocation. The draft uses a different per-game/day rule and epoch fence; an iframe start is unverified participation, not game completion.

### Demonstrating progress opt-out and restart

The opt-in development demo now lets the simulated player confirm turning sample progress off. In one in-memory reducer transition it clears sample points, simulated starts, link, invitation, suggestions and dismissed games, and invalidates prior sample consent/link/invitation/sharing/suggestion revisions. The parent view cannot turn progress on or off. Restart requires a new simulated 13+ confirmation, starts at zero and remains unlinked; the original three-point baseline applies only to the first loaded sample. Selected sample form values are reset too. Reloading still starts a new sample session, not a persisted choice. The checkbox is not age verification or legal consent.

Reducer tests cover confirmation, role restrictions, reset, stale actions and relinking prerequisites. Temporary Chromium checks exercise the flow in all 12 languages at phone, tablet and desktop widths; axe checks cover the confirmation and off state in Vietnamese, English and Arabic. These are simulated interface tests only, not cross-device, real-auth, server deletion or backup tests. Real account deletion, RLS, retention, accessibility and privacy review remain necessary before launch.

Research (no code copied): [Gami.Fied's confirmation component](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/dashboard/src/components/ui/confirm.tsx) shows an explicit confirm/cancel flow, and its [data retention notes](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/data-retention.md) distinguish erasure from backup retention. This demo does not claim either project's production guarantees.

### Experimental nickname edit adapter

`lib/progress-nickname-actions.js` is a dependency-injected, user-scoped adapter for the draft nickname edit and fence RPCs. The caller must capture a verified user's own RLS-scoped epoch and nickname revision before explicit confirmation, cancel on authentication/consent changes and recheck the current session before showing any response. The adapter performs local input checks (including rejecting control characters and unpaired UTF-16 surrogates) and preserves the database's ASCII-space trimming behavior; these checks are deliberately stricter than the SQL in some cases and are not identity verification. The name is self-chosen and can be deceptive or impersonate someone; safe display and abuse/privacy review are still needed.

On any uncertain edit result, including abort or an unrecognized response, it does not retry the edit. Reconciliation fences earlier captured nickname edits for that user and epoch before returning a point-in-time nickname and fresh edit revision. It does not prove which request caused the displayed value, and a fence can fail or arrive after the session changed. Only one reconcile wait is active at a time; a successful fence invalidates other pending edits in that same account and epoch. An aborted wait can leave server work running, so a later reconcile may overlap it remotely. Both editing and reconciliation can still execute after a client abort; the caller must hide stale results and obtain fresh confirmation rather than replaying. No retries, UI, production database or credentials are wired.

Tests combine the installed Supabase request builders with allowlisted simulated HTTP and isolated PGlite/RLS: a lost post-commit edit response, a different authenticated account, a stale edit, old invitation preview rejection, re-preview with fresh confirmation, and an old-epoch fence after opt-out/re-enable. Existing multi-session PostgreSQL tests cover competing edits and both fence orderings. This is not real Google authentication, PostgREST or an end-to-end production test.

Research (no code copied): [family-app's invitation source](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql) checks invitation status and locks acceptance; [TanStack Query's mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) cautions that asynchronous completions can be reordered. This project uses different invitation and fencing semantics.

### Demo nickname and invitation preview

The local development demo lets either simulated role edit its own sample name, with validation, an explicit save/cancel choice, focus handling and a 12-language reminder that a self-chosen name does not verify identity or parenthood. Pending sample invitations display the creator's current name. A creator's name edit, including a same-value edit or a change back, invalidates the local invitation revision so a previously captured acceptance cannot apply; changing the recipient's name does not change that preview revision. Switching roles clears the sharing confirmation checkbox so the recipient must check it after viewing the current name. Sample names and pending edits reset with demo opt-out or reload. The feature is entirely in memory and does not use the experimental real-account nickname adapter, which remains unwired.

Reducer tests cover both creator roles, unchanged/changed-back names, malformed input, stale actions and reset. A temporary Chromium run exercised rename, invalid input, focus, cancel and renewed invitation confirmation in 12 languages at three viewport widths; axe checks ran on the invalid-edit state in Vietnamese, English and Arabic. These checks do not establish accessibility for every browser or language, age, real identity, a server-side race, or production behavior. Names are untrusted text, not proof of identity; abuse/spoofing review remains necessary.

Reference (no code copied): [family-app's invitation migration](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql) includes inviter display names and locks pending invitations during acceptance, while [TanStack Query mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) discusses out-of-order completion. Local demo revisions are not distributed locks or a substitute for authentication.

### Draft nickname direction-control policy

The draft nickname creation/edit SQL and profile constraint now reject explicit Unicode bidirectional control/mark characters U+061C, U+200E/U+200F, U+202A–U+202E and U+2066–U+2069, plus line/paragraph separators U+2028/U+2029. The shared experimental JavaScript validator applies the same exclusions to consent, nickname edits, invitation previews/acceptance and the demo; it also rejects C0/C1 controls, malformed surrogate pairs and whitespace-only names. SQL and JS still have slightly different control/whitespace classifications, so the server remains authoritative and client validation is stricter for some inputs. Values are rejected, not silently altered; ASCII edge spaces are trimmed on entry. Demo error text explains the restriction in all 12 languages.

Ordinary Arabic and Hebrew letters, diacritics, and joiners remain permitted and are tested; nevertheless some legitimate names may need the excluded marks. This is an explicit usability/security tradeoff requiring multilingual and accessibility review. Direction controls can have legitimate uses. The rule does **not** detect homoglyphs, impersonation, deceptive wording, all invisible characters or mixed-script confusion, and a self-chosen nickname still proves no identity. Continue using bidi isolation when rendering, and verify senders independently. Existing names that do not satisfy the new rule would need a migration and user-friendly remediation before any real rollout; this is only a fresh draft and changes neither production SQL nor existing accounts.

Research (no code copied): [Trojan Source's regex notes](https://github.com/nickboucher/trojan-source/blob/e3dc153fcf465f4a84424ea874ff39be29adb1f7/RegEx/README.md) describe detecting unbalanced directional controls in **source code**, note false positives and explicitly do not cover homoglyphs. Nicknames are a different context; this draft deliberately rejects the listed marks rather than applying that regex, and does not claim to prevent impersonation. Tests exercise each forbidden code point and normal multilingual names in PGlite, local PostgreSQL and mock adapters; temporary Chromium checks cover the demo in 12 languages at three widths with axe checks in vi/en/ar.


### Nickname cancellation and bounded caller wait

The experimental nickname adapter now returns `unknown` promptly when its caller's AbortSignal fires, even if the underlying request ignores the signal. It removes its abort listener and suppresses a late response or rejection; it never automatically retries a nickname edit. The caller must supply its own timeout/deadline if desired. This bounds the local wait **only after the signal fires** and cannot cancel or roll back work at the server. Other action adapters, apart from the consent and invitation adapters described below, have not been changed and must not be assumed to have this behavior.

After an aborted fence wait, a later reconciliation may be sent while the first fence is still running or queued remotely. Either can rotate the nickname revision; a late earlier fence can invalidate the revision returned by the newer observation, causing a fresh edit to conflict. Observation is therefore not a durable lock or proof of causation. The caller must check the current account/session, handle later conflicts and seek fresh confirmation; no silent edit retry. Tests use the installed Supabase builder and simulated transport against isolated SQL to show both a post-commit delayed response and a late earlier fence superseding a newer revision. No live PostgREST or cross-device guarantee is claimed.

Reference (no code copied): [Supabase PostgREST transform builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts) stores the supplied AbortSignal, and its [request builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestBuilder.ts) passes it to fetch. A transport receiving a signal is not proof that the database rolled back.


### Consent cancellation and captured context

The experimental consent adapter also stops its local wait when the caller's abort signal fires, including during preparation and fencing, even if the transport ignores it. The caller supplies any deadline; no automatic timeout or mutation retry is introduced. After an uncertain enable or disable, progress stays locally paused until a successful fence; an aborted/failed fence does not release the pause. If abort happens during preparation, no usable view is returned, but the server might still have performed the preparatory operation. Results and errors remain generic. A caller must independently verify the account and hide stale results on session/consent changes.

The adapter now captures the user ID, epoch and consent version before calling `beginConsentChange`, rather than later reading a mutable view object. The mutation and subsequent fence remain bound to that original account. This does not itself subscribe to authentication or verify that the context belongs to the user. A late, previously aborted fence can still execute after a newer fence and rotate the consent version. A newly prepared confirmation may then conflict; a fresh observation and a new explicit confirmation are required, not an automatic retry. A successful fence provides only a point-in-time observation and cannot retract data already seen, or guarantee another device does not change state later.

An isolated simulated-transport test uses the installed Supabase request builders, in-memory context and PGlite/RLS: an opt-out commits but its response stalls, local abort keeps starts paused, an aborted fence runs after a newer fence, a stale enable is rejected and a newly confirmed enable succeeds. Other tests cover stuck/late enable, listener cleanup and a mutated view. These are not live Google authentication, network, PostgREST, production UI or cross-device tests. Database-backed tests do not establish deletion from backups.

Research (no code copied): [Supabase PostgREST builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts) accepts an AbortSignal; [TanStack Query cancellation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md) shows signals must be consumed. Its query cancellation behavior is not evidence a database mutation rolled back.


### Invitation cancellation and ambiguous outcomes

The unwired create/cancel and preview/accept adapters now share a local abort-aware RPC wait. An actual caller-supplied signal or deadline is required; a transport that never settles after abort no longer leaves these promises pending. An aborted mutation returns `unknown`, not confirmation of failure, and is never automatically replayed. An aborted preview returns no usable preview. The adapter suppresses late results, including a late invitation bearer code; the underlying transport or server may still have processed or temporarily held it. Do not log or persist bearer codes, put them into URLs, or assume an unreceived code proves the invitation was not created. A point-in-time fence count cannot recover a code or identify a particular invitation.

An aborted fence also returns unknown and a later fence may overlap remote work from the earlier one. A late fence can invalidate newer captured invitation versions, so a subsequent conflict needs a fresh view and new explicit confirmation. The caller must independently check account/session and hide stale results. The adapter does not impose a timer, verify identity, cancel server transactions or prevent other devices from changing state. Other family mutation adapters are unchanged.

Tests cover local aborts, a transport that never settles, late responses/rejections, listener cleanup, and the real Supabase request builders with simulated transport and isolated SQL/RLS. In that simulation create, accept and cancel each commit before their response is delayed and aborted; reconciliation observes only a count or fences, not a recovered bearer or proof of acceptance. This is not a live PostgREST, Google login, real-user or cross-device test. Draft SQL and production were not changed.

Research (no code copied): [Supabase PostgREST signal handling](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts) forwards a supplied AbortSignal, which is not proof of rollback; [family-app's invitation migration](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql) uses a different email-based invitation model. Our bearer-code and fencing rules are distinct.

### Local cancellation of unverified play starts

The unwired play coordinator now stops its local wait on context invalidation even if a hashing implementation or injected sender ignores abort. It unsubscribes and does not dispatch a late hash result. The separate experimental Supabase sender likewise stops waiting when its caller's signal fires; neither helper provides its own deadline. The coordinator checks the captured account/epoch/context revision again immediately before invoking the sender and suppresses late success or error. Its `cancelled` status means only that the local result was discarded: the start may already have committed. No retry, offline queue, URL, token or error details are stored by these adapters.

The context must synchronously notify subscribers on session, consent and lifecycle changes. If it silently changes while a request is stuck, there is no independent timeout or cross-device signal. Database auth and epoch checks remain necessary; cancellation cannot undo a server commit. Isolated tests demonstrate a start committing before its delayed response while local invalidation returns `cancelled` and the point remains. Another simulated opt-out deletes its isolated rows before the delayed start response returns. Both use installed Supabase request builders and simulated HTTP, not live PostgREST or Google authentication. An iframe start is still unverified participation, not completion, and none of this is wired into the production catalog.

Research (no code copied): [Supabase PostgREST request builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestBuilder.ts) passes the caller's signal to fetch; [Gami.Fied's idempotency notes](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/idempotency.md) discuss duplicate event handling. Our draft's per-game/day uniqueness is a different rule and is not a general idempotency key or license to retry uncertain requests.

### Local cancellation of context refresh

The unwired context store cancels its local wait for verified-user or profile reads on invalidation, consent pause, replacement refresh or disposal. Late results and failures are discarded; listeners that synchronously trigger another refresh cannot let an older revision overwrite it. There is still no independent timeout. Stopping the local wait does not cancel Supabase auth's underlying operation or release any auth-client lock, and it does not establish cross-device consent freshness. Database account and epoch checks remain essential. Supabase's [GoTrueClient getUser implementation](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/auth-js/src/GoTrueClient.ts) awaits initialization and may acquire a client lock; this informed the local-wait boundary, not a claim that cancellation reaches auth. No source code was copied.

### Local cancellation of family activity reads

The experimental activity reader and view now stop their local wait on invalidation even when a transport ignores its abort signal. They discard late results and errors, unsubscribe the reader and keep the view hidden. A context recheck immediately before deferred dispatch and a generation fence protect against synchronous listener reentrancy; a refresh does not report success if a listener immediately invalidates the displayed result. The tests include the installed Supabase RPC builder with simulated HTTP plus deliberately stuck link and activity reads; this is not live Realtime, browser cross-device or production testing.

This adds **no network deadline** and cannot retract data received by the browser or cancel server execution. A missing invalidation event can still leave a read pending indefinitely, and a silent remote revocation can remain unseen within the previously documented lease and browser lifecycle limits. RLS, SQL authorization and all privacy, monitoring and release blockers remain necessary. [TanStack Query's cancellation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md) describes passing an AbortSignal to query functions and query-state behavior; it is a reference for cancellation design, not a guarantee of server-side cancellation or remote revocation. No source was copied.

### Sample recommendation revision safeguards

The development-only in-memory demo now scopes sample suggest, dismiss and restore actions to the simulated role and the current suggestion revision. Dismissal and restoration both advance that revision, so a queued action from before a dismissal/restore cycle, unlink or reset cannot silently affect the later sample state. A single demo-wide revision conservatively invalidates actions for other sample games as well. Suggest accepts only the three fixed sample games and two fixed wording styles; it is not free-text moderation. These reducer checks are illustrative, not identity verification, a production authorization boundary, or the draft SQL's independent link/suppression versioning.

As background, [Gami.Fied's event ingestion](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/apps/api/src/services/event-ingestion.ts) explicitly distinguishes duplicate requests and idempotency mismatches inside its event workflow. That server-side transactional design differs from this local revision check; this demo does not implement server idempotency or safe retries. No code was copied. Existing recommendation timing-leak and other production blockers remain unresolved.

### Local cancellation of recommendation mutations

The four unwired recommendation adapters (parent suggest/remove and player dismiss/restore) stop waiting locally when their caller's signal aborts, including during a reconciliation fence even if the transport ignores abort. An aborted mutation or fence remains **unknown**: it may have committed, and the adapter neither retries the mutation nor identifies what happened. An isolated PGlite/RLS lifecycle using the installed Supabase builder simulates a suggestion committed before an abort-ignoring HTTP reply, then fences it; this is not real Supabase or cross-device testing. Tests also cover late success/rejection and all four adapters, and simulate an earlier aborted fence rotating the link version after a later successful fence.

A later fence may be attempted after an aborted fence has returned locally; the earlier server operation might still execute afterwards and rotate a version after the later observation. Thus an observed fence is a point-in-time result, not a durable promise or proof of attribution. Hosts must invalidate old confirmations and obtain fresh user action; there is no automatic timeout, queue, retry or rollback guarantee. Existing privacy, anti-abuse and timing-inference release blockers remain. The [Supabase PostgREST builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestBuilder.ts) passes its stored signal to fetch; this does not establish server cancellation. No code was copied.

## Optional isolated family curation gate (not deployed)

The base `family_progress.sql` only checks whether a game is in the active progress catalog; that **does not mean it is appropriate**. A separate experimental `supabase/drafts/family_curation.sql`, applied only after the base draft in isolated tests, adds a default-deny review gate for family suggestions. It is not a migration and must not be applied to a live project. The draft requires a manually inserted approval for the active game, exact catalog SHA and current catalog epoch. It gates participant RLS reads and replaces the base six-argument recommendation RPC with an eight-argument version that requires captured review tokens. The unwired `family-curated-recommend-actions.js` adapter targets only the optional draft; the older adapter remains for the base draft. Neither is connected to a UI or production. The gate does not restrict ordinary gameplay or participation points. There is **no deployed admin UI, reviewer writer, verified reviewer identity, audit history or production curation workflow**; the additional isolated admin draft below is not installed. Test fixtures are not actual approvals, and no real games have been reviewed here.

A snapshot update rotates a random epoch even if its SHA returns to a previous value; every review update rotates its random revision, and deletion/recreation generates a new revision. Each suggestion stores both markers. Reapproval, review recreation, snapshot rollback and old unversioned rows do not automatically reveal old suggestions in a fresh RLS read. An explicit new parent action using current captured link and review markers can atomically replace the stale row for that exact game/link; it still respects player suppression and duplicate current suggestions remain a no-op. The SQL locks profiles, link, snapshot, catalog and review in that order; review withdrawal and insertion serialize in the tested PostgreSQL lock orderings. These markers are ordering tokens, not proof of user intent, identity, safety or review quality.

Important limitations remain: stale hidden suggestions for other games still count towards the per-link limit until an explicitly operated cleanup runs; the experimental bounded primitive described below is not scheduled or deployed. The optional draft now overrides dismissal and parent removal so a previously known hidden ID cannot suppress or remove a suggestion after its review or catalog epoch changed. Both keep the account/epoch and mutation-version checks, and lock the recorded review until the mutation completes. Their fences rotate the caller’s mutation version but report availability only for a currently visible reviewed row. The result is still a point-in-time observation, not proof of which action occurred. Other privileged writers or future cleanup jobs must honor the same locking discipline; a complete concurrency/security audit remains a release blocker. RLS checks are snapshot-based: a running SQL statement or repeatable-read transaction can see older data, and prior views cannot be recalled. The draft has no live cross-device, PostgREST or Realtime verification. The reviewed-token RPC exposes approval availability and opaque revision/epoch for a supplied game key to any signed-in account, not reviewer or family details; it is not a discovery API. The caller must capture these before confirmation, recheck its account and never silently refresh and retry; cancellation and uncertain writes remain ambiguous.

A catalog SHA is only a version label, not proof of a genuine deployment or that a game is inoffensive. Remote iframes, links, advertisements, localization and game content can change independently of the repository commit. Human review, reporting, periodic re-review, provenance, provider agreements and legal/privacy/security review remain required; approval is not a guarantee of safety. Every catalog snapshot update conservatively invalidates all prior approvals, potentially disabling all suggestions until re-reviewed. More complete lock/deadlock, operational and security analysis is necessary, including trusted writers respecting lock ordering; no production writer is supplied.

Isolated PGlite tests cover default deny, privilege boundaries, withdrawal/reapproval, delete/recreate, snapshot rollback, stale tokens, legacy rows, RLS and player suppression; real PostgreSQL sessions test both lock orderings of withdrawal or snapshot synchronization versus suggestion, and withdrawal versus dismissal or parent removal. The installed Supabase builder and curated adapter are exercised against isolated SQL using simulated HTTP, not live services. [Discourse's reviewable model](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/app/models/reviewable.rb) describes review-state transitions and notes the limits of a SELECT-before-INSERT under concurrency. Its social-content moderation workflow is different from assessing embedded games; no Discourse code was copied and its model is not evidence a game is safe.


The revised mutation functions are specific to the optional curation draft; the base SQL remains unchanged. Isolated tests cover stale IDs after withdrawal and reapproval, current IDs, suppressed-game effects, participant access, a lost committed dismissal response via the Supabase builder and a review-aware fence. A late request, already displayed content or data held by a browser cannot be recalled. The review lock is not a policy determination about external game content. [Discourse reviewable transitions](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/app/models/reviewable.rb) record status transitions and actor history; the separate isolated admin draft below prototypes an authenticated writer and history, but no workflow or audit history is deployed; no code was copied.


### Bounded stale curated-suggestion cleanup (isolated only)

The optional curation draft now defines a service-only `game9k_purge_stale_family_suggestions(limit)` primitive. It selects and deletes at most 1–1000 old or unversioned suggestion rows that do not match the current catalog epoch and approved review revision, skipping row locks. Current matching suggestions, player suppressions and points are not deleted. It returns only the affected count. A test demonstrates freeing the 20-per-link limit so a parent can make a **new** explicit suggestion; nothing is resent automatically. The base family draft and production are unchanged.

Safety depends on the draft invariants: catalog changes use the guarded snapshot path (which rotates epoch), review updates rotate revisions, generated tokens are never intentionally reused, versioned recommendations are inserted only by the guarded RPC, and privileged writers cannot backfill or directly manufacture tokens. An arbitrary privileged write, disabled trigger, reused token or out-of-band catalog mutation can violate the assumption that stale rows cannot become current. A future migration must validate legacy rows, privilege boundaries, transaction ordering and operator workflows. No production writer, scheduler, retention job, service credential or monitoring has been provided.

`SKIP LOCKED` skips row locks only: a zero result is not proof that no stale rows remain, table locks can still block, and the batch size does not bound scan cost or execution time. Snapshot isolation can delay cleanup or cause a serialization failure; an uncertain response may follow a committed delete. A future trusted worker needs bounded server-side statement/lock timeouts, repeated later passes, aggregate monitoring, overlap control, protected credentials and explicit handling of uncertain outcomes; no count is an erasure certificate. Tests use isolated PGlite/RLS, an installed Supabase request builder with simulated lost HTTP response, and actual PostgreSQL sessions for skipped locks and repeatable-read snapshots. They do not establish live Supabase, cross-device or production behavior. The [Supabase Auth cleanup](https://github.com/supabase/auth/blob/0c8e2523a25d295cc56ad8dda3175bb0d131fcae/internal/models/cleanup.go) uses bounded `SKIP LOCKED` batches and metrics for its own authentication data; this is a reference, not a complete worker here. No code was copied.


### Isolated admin review and audit draft

The optional `supabase/drafts/family_curation_admin.sql` is a separate experiment layered on both family drafts and the existing Studio-style `game9k_admins` table. It is **not a migration and has not been applied to Supabase**. Its admin-only prepare RPC captures the current active catalog SHA, random epoch, prior review revision and shared per-game intent version before an explicit decision. A previous review from another epoch is returned as not current. The decision RPC takes an expected user ID, verifies `auth.uid()` and current admin membership, locks membership and current catalog/intent/review state, compares the captured tokens, and atomically rotates the intent, writes the review and records history. Simultaneous first decisions and old confirmations conflict rather than silently overwriting. Approval or withdrawal is not proof a game is suitable; external games and ads can change without a catalog commit. Revalidation, moderation standards and a report/escalation process are still missing.

A user-scoped admin-only history RPC returns at most eight rows per keyset page for one game, ordered by millisecond timestamp and UUID. Pages are not a frozen snapshot under concurrent changes; consumers must preserve the exact cursor and escape the untrusted note as text. The note is required, trimmed, limited to 500 characters and excludes control characters; that is not PII detection, spoof prevention or content moderation. Review history can contain sensitive information and needs a retention/access/disclosure policy before real use. Deleting an auth user sets the audit actor to NULL but retains the note and decision; that is neither complete erasure nor durable identity evidence. Table writes are denied to ordinary application roles; database owners and other privileged operators can still alter data, so the history is not tamper-proof.

Tests run isolated RLS/SQL and installed Supabase builders with simulated HTTP, including a committed review followed by a lost reply, authorization, pagination, stale decisions and audit rollback. Real PostgreSQL sessions test concurrent first/update decisions, admin revocation and catalog synchronization in both lock orders. A lost reply still means an unknown outcome: no blind retry, and a later review or history observation cannot establish attribution with certainty. The history page is not a live identity or production audit. There is no connected admin UI, production writer, deployment, real game review or production data change. Google identity verification and admin membership setup remain responsibilities of the existing production system, which this draft does not modify. Further security, legal/privacy, review-quality, lifecycle and accessibility work remains mandatory. The [Discourse review transition model](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/app/models/reviewable.rb) records an actor and transition history; it is a different moderation system and no code was copied.


### Fencing an uncertain admin decision

The isolated admin draft also contains an admin-only per-game intent marker and fence, and `lib/family-curation-admin-actions.js` provides an unwired, user-scoped prepare/decision adapter. Preparing may create a marker but does not approve a game. The caller must independently verify the session and capture the snapshot before displaying a decision; a changed account or state requires a fresh explicit confirmation. If a dispatched decision fails or is locally aborted, the adapter reports `unknown` rather than retrying. A successful fence rotates the shared game marker, invalidating **all** previously captured decisions for that game across admins, but does not change the approval, write a moderation-history entry, or prove which request committed. It may fence inactive catalog entries; a missing entry returns false.

Cancellation is only local, has no built-in timeout and cannot undo a server commit. A fence whose response was lost can itself execute after a newer successful fence and invalidate a newly prepared decision; no result is a durable promise of future state. No automatic retry or offline queue is supplied. The marker is restricted from application table reads, is deleted if its catalog row is deleted, and is an ordering token, not a verified identity or evidence of moderation. Real PostgreSQL tests cover both ordering cases with two admins and a later fence invalidating a new confirmation. An isolated Supabase builder/PGlite simulation covers a decision arriving after a fence and a locally aborted request; these are not live authentication or PostgREST tests. [TanStack Query's mutation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) notes that asynchronous mutation completion order may differ from invocation and that retries are configurable. Its behavior does not establish rollback or make our mutations safe to retry. No source code was copied. This remains an undeployed optional draft, with no connected review UI or actual approvals.


### Development-only review interface sample

With `FAMILY_PROGRESS_DEMO=1 npm run dev`, `/family-review-demo/` provides an unlinked development-only, 12-language in-memory mock for three fictitious games. It previews a sample approve/reject decision and required reason before explicit confirmation, shows eight history entries per page, and simulates catalog changes that invalidate old sample decisions and pending confirmations. Switching sample games filters the history. Reloading erases decisions and reasons; the shared site language preference may still be stored by the language selector. There is no authentication, network mutation, actual admin identity, database, real game preview or audit log. The sample's local revision counter is not a database authorization boundary or a full model of the SQL intent fence. The banner explicitly says no real game is reviewed and approval does not guarantee suitability of changing external content.

This sample does not connect to the optional admin SQL or adapter; a production interface still needs account and admin verification, curation criteria, content examination, session/lifecycle invalidation, safe handling of uncertain commits/fences, privacy, accessible feedback and a genuine reporting process. Tests cover reducer revisions and 12-language copy; local Chromium exercises the preview, stale confirmation, cancellation and saving at three widths in all languages, plus history pagination, reload and axe checks for Vietnamese, English and Arabic. A local production-mode server returned 404 for the gated route even with the flag enabled; no live Supabase or deployed production behavior was tested. [Discourse's review transitions](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/app/models/reviewable.rb) illustrate recording actions and reviewer status, not the suitability of game content. No code was copied.

### Isolated curated catalog pages for linked parents

The optional curation draft now offers `game9k_family_curated_catalog` and the unwired `lib/family-curated-catalog-reader.js` for a linked parent. A SQL statement checks the authenticated account, captured progress epoch and parent link, then returns at most eight active keys with current review epoch, revision and catalog SHA, ordered by key using the C collation. It returns no names, URLs, reviewer notes, player activity or suppression list. The separate reader rejects malformed or out-of-order pages and stops its local wait on account, link or catalog invalidation; its supplied subscriptions are only hints and are not implemented as live subscriptions here. An empty page does not distinguish an invalid/unlinked account from a valid account with no results and is not proof of authorization.

A full page supplies a **tentative** next cursor; the next page can be empty. The eight-row output limit does not bound database scan cost or execution time. The cursor binds its last key to the catalog epoch, and a changed epoch rejects it, requiring a fresh browse. Review changes within the same epoch can still add, remove or change entries between pages: this is not a frozen snapshot, a completeness guarantee or immediate revocation. The parent must capture the selected game's returned review tokens and link version before explicit confirmation; the review-aware SQL mutation rechecks them. A real host must independently verify the current account, clear displayed results on lifecycle changes, safely map keys to the verified catalog without fetching arbitrary URLs, and provide appropriate stale/error feedback. No real-time transport, caching, user interface or production connection is supplied.

The list deliberately does not filter by a player's private suppression: a suppressed game may appear but cannot be successfully suggested. Other existing errors and timing can still reveal signals, and listing approved keys reveals the scope of curation to linked parents. No part of this proves external game, advertising or linked content is safe or unchanged. Tests use isolated PGlite/RLS and installed Supabase builders with simulated HTTP, including abort and stale review cases; a real PostgreSQL repeatable-read test demonstrates a page can retain an old approval after withdrawal. No live PostgREST, Google authentication, cross-device or production testing was done. [Discourse's keyset pagination implementation](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/lib/json_api_kit/adapters/active_record/pagination/keyset.rb) treats ordered keys as cursor inputs; our small single-key draft has different semantics and no source code was copied.


### Experimental local label lookup

The optional RPC now also returns the catalog SHA for each row. The unwired `lib/family-curated-catalog-labels.js` can map SHA-256 keys to plain-text titles from a complete catalog whose exact SHA and provenance the **host must independently verify**. It snapshots inputs before hashing, uses the exact HTTPS URL without normalization or fetching, rejects missing keys, hash collisions, conflicting titles for one URL, mismatched SHAs and malformed inputs, and returns no URLs. It trims title whitespace but does not translate titles, sanitize HTML or validate remote game content. Render titles as text, never HTML. The SHA is a version identifier, not authentication or a safety guarantee; the helper itself does not obtain or verify the catalog. A caller must discard results on any account, link, catalog, review or lifecycle change during or after lookup and must not hold onto stale labels or tokens. Empty results cannot independently identify a catalog version. Hashing the entire catalog is bounded by item count, not execution time, and is not abortable. There is no UI, live subscription, verified catalog loader or production connection.

[TanStack Query's pagination guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/paginated-queries.md) shows that previous page data can deliberately remain as placeholder while a new page loads. For these review-bound pages, a future host must not mistake such placeholder data for a current approval or carry it across identity, link, epoch or lifecycle invalidation. This prototype does not use TanStack Query or copy its code. Tests cover hash mapping, mismatches, duplicate ambiguity, mutable inputs and one checked-in catalog entry; they do not verify deployment provenance or external content.

### Experimental single-link catalog paging view

`lib/family-curated-catalog-view.js` is an unwired in-memory coordinator over the curated catalog reader. It fetches forward and backward using private cursor history (previous pages are re-read, not cached), exposes at most one validated eight-item page, and clears that page immediately while loading or on error. A full page only indicates a tentative next page; a final empty page is possible. A new request supersedes a pending request, and account, link or catalog/review invalidation permanently closes the view and stops its local wait, even if the transport ignores abort. Reentrant listeners and late results cannot publish an older page. The view owns no game names, URLs, UI, persistent cache, authentication or service credential. Cursor history is capped at 1,250 pages (10,000 items); if the last allowed page is full, `limitReached` warns that more may exist and forward navigation stops. A full page can also be the actual final page.

The host must first verify the selected parent link under RLS and provide three synchronously registered invalidation subscriptions. It must render solely from `getSnapshot`, clear any separately held copies, invalidate on hidden/offline/pagehide and before resume, and recreate the view after re-verification. These callbacks are hints, not a delivery guarantee; there is no lease or timer. Silent remote withdrawals, a browser asleep without events, or a previously seen page cannot be revoked by this coordinator. Review changes can occur within one catalog epoch and keyset pagination is not a frozen set; a successful read cannot guarantee future suitability or mutation success. Label resolution is separate and its results require the same lifecycle checks. There is no real-time connection, browser integration, live PostgREST or production deployment here.

[Discourse's paginator](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/lib/json_api_kit/adapters/active_record/pagination/paginator.rb) uses cursor positions for forward/backward navigation; this draft instead stores prior cursors locally and re-reads each page, with different consistency and authorization assumptions. No code was copied. Tests cover local invalidation, out-of-order/reentrant completion and forward/backward navigation, plus the real Supabase request builder against simulated HTTP and isolated PGlite SQL.

### Experimental browser lifecycle wrapper for curated pages

`lib/family-curated-catalog-browser-view.js` wraps one single-link pager and permanently closes it on visibility changes, freeze/resume, pagehide/pageshow, offline/online, or an underlying auth/link/review invalidation. It also checks current visibility and `navigator.onLine` on each public operation. Lifecycle transitions never automatically reload data: the host must reverify account and link, then construct a new view. Registration failures, including synchronous event delivery, clean up listeners. Previously delivered items cannot be recalled, offline/visibility flags and events are imperfect hints, frozen pages might not execute code, and there is no guaranteed detection of remote review withdrawal, timer, or server-side freshness lease. The host still needs to clear its own copies and safely handle label lookup and suggestion confirmation.

[GoogleChromeLabs page-lifecycle](https://github.com/GoogleChromeLabs/page-lifecycle/blob/a32563d198a7e4f5c2338fe6a53a02fd5857992b/src/Lifecycle.mjs) models visibility, freeze and page transitions and notes that browsers may skip states. This adapter intentionally has much simpler fail-closed semantics; it is not a compatibility polyfill and no code was copied. Tests simulate browser events, missing events, reentrancy, registration failure, and an uncooperative pending request; a bundled Chromium smoke check used a synthetic pagehide event. It does not test actual browser BFCache behavior, real network disconnects, cross-device signals or production. The cursor history is bounded at 1,250 pages, with a visible `limitReached` indication when a full final allowed page may have successors.

### Development-only parent catalog sample

`FAMILY_PROGRESS_DEMO=1 npm run dev` exposes `/family-catalog-demo/` in development only. It is not in navigation and is blocked in production mode and Vercel production. This separate 12-language interface uses twelve numbered fictional games, eight per page, and a preview and confirmation for a sample suggestion. A button simulates withdrawal and restoration of game 01's sample approval; the change invalidates already-open confirmations, removes that sample from the list and removes its existing sample suggestion on withdrawal. Restoring approval does not restore a suggestion. Reload resets all sample decisions; only the shared site language preference may persist. It is not synchronized with the separate family or admin review demos, has no actual parent/child account, database, network mutation, content, review or safety guarantee. It deliberately does not use the experimental SQL, pager or catalog label helpers; this is a UX illustration, not an end-to-end test of them.

[Discourse's forward paginator](https://github.com/discourse/discourse/blob/56d9cb2f3a5f621aadce1b34283bf944f8e22036/lib/json_api_kit/adapters/active_record/pagination/paginator/forwards.rb) exposes next and previous navigation over a server-backed cursor; this sample instead slices a small local array, makes no claim of cursor consistency and copies no code. Tests cover sample state, stale confirmations and route guard. Chromium checks all twelve languages at 375, 768 and 1280 pixels, including paging, focus, cancellation, stale confirmation, duplicate suggestion and reload; axe checks Vietnamese, English and Arabic at mobile width. A local production-mode server returns 404 for the route with the demo flag set. No live account or deployed production behavior was tested.

### Experimental lifecycle-aware labeled paging composition

`lib/family-curated-labeled-browser-view.js` composes the unwired browser pager with the local title resolver. It takes a host-verified immutable catalog and SHA, snapshots URL/title pairs, exposes one frozen labeled page without URLs, and clears it during both pagination and hashing. SHA mismatch, absent or ambiguous keys, malformed catalog or failed hashing produce a generic unavailable state. A newer page, account/link/review hint or browser invalidation prevents an older digest from publishing; local wait settles on invalidation even if a digest stalls. Crypto work itself cannot be stopped, and there is no independent timeout. The host must render `getSnapshot()` only, clear its own copies and render titles as text.

**Provenance is still a blocker:** the host must independently authenticate both the exact catalog and its titles at the reported SHA. The existing manifest/sync prototype checks URL keys, not deployed title equivalence; it is not sufficient proof for this label input. No verified label loader, actual auth/link subscription, review signal, UI or production connection is provided. Subscriptions and lifecycle events are lossy: an isolated test demonstrates that a silent review withdrawal leaves a previously delivered snapshot visible until an invalidation or new read. Even a fresh approval is not a safety guarantee for external content. Empty pages cannot prove catalog SHA. Subsequent suggestion submission must independently recheck review and link versions, and already seen data cannot be recalled.

[Vercel SWR's request race handling](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts) discards an older request when a later request wins; the composition similarly fences local asynchronous results, but does not implement SWR caching or guarantee server freshness. No code was copied. Tests exercise stalled hashing, reentrant observers, mismatched catalogs and invalidation; an isolated PGlite/RLS integration with the real Supabase request builder and simulated HTTP covers paging and review withdrawal. A bundled Chromium smoke check used a synthetic pagehide; no real cross-device, BFCache, live PostgREST or production test was performed.

### Draft title provenance comparison

`lib/progress-catalog-label-provenance.js` provides a title-manifest producer and an **unwired** dependency-injected comparison. It validates bounded HTTPS URL/title entries, rejects conflicting titles for an identical URL, compares the exact URL/title multiset (including duplicates and whitespace) from the proposed manifest and immutable source, and checks the same deployment-shaped observation before and after. It returns frozen copies suitable as inputs to the experimental label resolver. The existing GitHub source reader now also has an optional title-preserving variant, using the same fixed repository, immutable SHA, bounded responses and pinned build scripts. The existing URL-only reader keeps its prior result shape. The producer is used by the public manifest route described below; no service client, job or production mutation is connected.

The manifest's deployment metadata is a self-report. The dependency-injected verifier **does not itself authenticate** the provider, prove `PROMOTED` state, constrain a supplied transport, verify response size/timeouts or authenticate the code that produced the deployed manifest. Before any production use, independently review and validate the experimental fixed-origin reader and authenticated Vercel alias/deployment resolver (including actual `PROMOTED`, project, main and current alias), implement and establish the provenance of the manifest producer and source parser, and bound all transport work. A deployment can change after the second observation; these checks do not give an atomic deployment lease or safe game-content guarantee. The catalog result contains external URLs and is server-side prototype data: never fetch these URLs during verification or expose them via the labeled page. Labels should only be rendered as text. Nothing here verifies ads, translations, descriptions, game content or user-supplied content beyond the exact title and URL fields.

[GitHub Actions' download-artifact implementation](https://github.com/actions/download-artifact/blob/9000827ccba6bdab643e8b6fd33ac0654aef8333/src/download-artifact.ts) passes an expected digest and handles mismatches explicitly. This prototype compares complete canonical fields rather than adopting the artifact protocol or treating an unauthenticated hash as proof; no code was copied. Tests use a mocked provider and GitHub transport, current repository catalog fixture, changed titles and duplicates, deployment races, mutable inputs and the existing label resolver. No live Vercel, GitHub, production manifest, external game or Supabase write was tested in this change.

### Unwired server composition for label provenance

`lib/progress-catalog-label-server.js` composes the fixed-project Vercel resolver, fixed-repository title-preserving GitHub reader, title comparison and a fixed-origin reader for `/api/progress-label-catalog-manifest/`. The resolver checks the canonical alias, expected team/project and repository, main commit, `READY` and `PROMOTED` status, before and after the comparison. The Vercel token is supplied only to the Vercel request headers and errors are generic; the server-controlled target is frozen. Tests verify this with a mock credential and simulated HTTP responses and feed a matching result to the local label resolver. The route exists in this checkout, but its deployment has not been verified; absent route or build metadata fails closed. There is no scheduler, secret retrieval, service-role client, live request or write in this composition.

This is not a production trust attestation. The manifest is self-reported, transport and provider API behavior are only mocked in these tests, and production deployment of the manifest producer has not been verified or independently attested. A trusted server must obtain and protect the credential, constrain access to this function and validate Vercel/GitHub semantics and catalog producer provenance. Response size checks and transport abort depend on cooperating transport; the composition also enforces a local wait deadline as described below. Alias or content can change immediately after the last observation, and the result exposes public catalog URLs to server-side consumers only. Real content, advertisements and safety remain unverified. No real Vercel, GitHub, manifest, Supabase or production behavior was tested here.

[Vercel CLI's alias helper](https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/util/alias/get-deployment-by-alias.ts) chooses a recent READY deployment for an aliasing workflow. This verification has a different purpose: latest READY alone is not evidence that the canonical production alias points to a PROMOTED deployment. No CLI code was copied.

### Public label catalog manifest route

`GET /api/progress-label-catalog-manifest/` produces only public URL/title pairs from the build-generated catalog and self-reported build deployment ID, SHA, branch and environment. It emits `Cache-Control: no-store, max-age=0` and `nosniff`; missing or invalid metadata, invalid entries and conflicting titles for one exact URL return a generic 503 rather than a valid-looking partial catalog. The route does not read authentication, progress, family records or secrets, and does not call external URLs. It is public and not a review decision, attestation, source of account state or guarantee of external content safety. Its build metadata alone does not prove that the canonical production alias is PROMOTED or that the deployed producer matches source; independent Vercel/source verification remains required, as does protection against post-check changes.

The existing server composition can read this fixed route if it becomes available; it is still not wired to a real job or UI and its credential and provenance assumptions remain. The route is in repository source; the later observation below records a matching deployment at one point in time. Local production-mode HTTP tests used fictional build metadata and verified a 200 response containing all 468 current source entries, only allowed fields and no-store headers. A separate build without metadata must return 503. These tests do not verify real Vercel deployment or external content. [Next.js's no-store route-handler test](https://github.com/vercel/next.js/blob/62f94d4a9a8fc30e79a6295413cfeba462ab75ac/test/e2e/app-dir/app-static/app/route-handler/no-store/route.ts) illustrates dynamic response handling; our response also sets explicit no-store headers. No code was copied.

### Bounded local verification wait and deployment observation

The server-only label comparison now accepts an optional trusted caller signal and a bounded local timeout (30 seconds by default, configurable only by trusted server code from 1 to 60,000 milliseconds). It races each verification phase and fetch against cancellation, forwards a combined AbortSignal, prevents later phases or new requests from starting after cancellation, and best-effort cancels a response arriving late. Failures remain generic and no retry is automatic. Cancellation settles the local wait; it cannot stop synchronous CPU work, guarantee that an uncooperative network or locked stream releases resources, undo remote work, prove that no traffic was sent, or make the two deployment observations an atomic lease. The transport still enforces its existing response-byte limits when it cooperates. No scheduler, caller identity enforcement, credential provisioning or UI is supplied.

On inspection after PR #185 merged, Vercel reported deployment `dpl_5hBkjAPymGA2ahudwMUzUUxGaV9d`, commit `9aa8122f888aa1fba672ba28ebf89e84dcf95e65`, as production READY/PROMOTED with `game9k-play.vercel.app` assigned; a read of the public label endpoint returned matching self-reported ID and SHA. This is a point-in-time observation, not proof that the full catalog matched the source, that the alias cannot change, or that any family feature or safety review is live. No production verification job or Supabase writes were run.

[TanStack Query's retryer](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/packages/query-core/src/retryer.ts) distinguishes cancelling a run from stopping future retries. This prototype performs no retries and independently fences its phases; it does not copy that code. Tests use stalled mocked fetches and streams, late responses, pre-aborted and later-aborted callers, invalid timeouts, and a fresh subsequent read. They do not prove transport resource reclamation or remote freshness.

### Reviewed-source guard for the label producer

The unwired server composition now compares SHA-256 hashes of three reviewed files—label manifest route, manifest builder/comparison module and game-key validator—both locally and at the same immutable GitHub commit reported by the Vercel resolver. The exact fixed paths use bounded, no-redirect reads, and an intentional edit requires review and an explicit pin update. A mismatch, missing file or failed read prevents returning labels. This is in addition to the existing pins on the catalog extraction and build preparation scripts; it does not replace the independent comparison of the actual URL/title multiset. An HTTP test simulates all requests and tests changes to each producer file. Read-only GitHub API checks showed that the three files at the previously observed PR #185 deployment commit match these current local pins; no Vercel credential or live end-to-end verifier was used.

**This is not signed provenance or proof of deployed bytes.** The guard trusts its own pinned constants and the server's GitHub/Vercel transports, and does not pin every configuration file, dependency, runtime, compiler, deployment build step or intermediary. A changed/untrusted build could still produce a matching self-reported manifest; a valid response or Git commit is not a signed build attestation. Deployment and review can change immediately after observation, and actual games and ads remain outside this check. Production use still requires independent review of the trust chain, secret handling, Vercel semantics and build integrity, plus real integration and monitoring. Hash pins can cause availability failures after legitimate edits until reviewed and updated.

[SLSA Verifier's trust model](https://github.com/slsa-framework/verifier/blob/f1ac66ded4cc307c169d26b31463e8e425260d46/README.md) distinguishes unverified claims from signed, identity-bound attestations. This draft has no such signature or identity binding; the source reference is for the distinction, not code or an assertion of SLSA compliance.

### Read-only GitHub source diagnostic

After `npm run build` or `npm run dev` has generated `data/games.json`, a trusted operator can run `node scripts/check-family-catalog-source.js <full-lowercase-commit-sha>` with authenticated `gh` installed. The command uses six fixed repository paths at that immutable SHA, validates the two build-script and three producer pins, and compares exact local and source URL/title multisets. It prints only the SHA and entry count, not file contents, URL lists, subprocess errors or credentials. No shell is used for `gh` calls, the SHA and paths are strictly constrained, each call has a bounded output and timeout, and no game URLs are fetched. Missing, oversized, invalid or conflicting data fails closed. The GitHub Contents JSON endpoint may omit file content above its size limit; the diagnostic will fail rather than accept an empty value.

A read-only execution against commit `9aa8122f888aa1fba672ba28ebf89e84dcf95e65` returned 468 entries matching this checkout's generated local catalog; it also passed the five pinned source files. This did **not** read the deployed manifest, authenticate Vercel, verify a signed build, inspect game content or run any Supabase mutation. The commit must be independently established as the intended production commit; source equality alone does not establish deployment. The diagnostic and its limits are separate from the unwired server verifier.

During this check, `gh api` with the raw JSON media type rendered literal control escape sequences in source output differently from byte-exact HTTP (`\\u0000` appeared as caret notation), causing false hash failures. The diagnostic instead requests the JSON base64 `content` field, validates and decodes it without printing the decoded bytes. [GitHub CLI's ASCII sanitizer](https://github.com/cli/go-gh/blob/23185debd028cc1336f7c99f05cebd2401ef0c4b/pkg/asciisanitizer/sanitizer.go) describes transforming control codes and JSON control escapes for terminal safety; no sanitizer code was copied or disabled. Tests use mocked subprocesses, fixed-path enforcement, byte-preserving decoding, changed source and generic failure handling. This diagnostic does not establish a trusted identity for arbitrary local `gh` binaries or PATH configuration.

### Public manifest/source comparison diagnostic

`node scripts/compare-family-catalog-manifest.js` is a read-only operator diagnostic. It reads the fixed public label-manifest endpoint, uses its self-reported full SHA to read the six fixed GitHub source files through `gh`, verifies the existing parser and producer pins, compares the complete URL/title multiset, then reads and compares the manifest a second time. It accepts no command-line URLs, account data or secrets, makes no game URL requests, limits response sizes and local waiting, and prints only the self-reported SHA and count on success. Invalid fields, missing content, changes between reads, source mismatch or cancellation fail closed with a generic message. It has no Supabase or Vercel credential, does not write data, and is not connected to the site or any scheduler.

A successful comparison **does not verify that the canonical alias points to a PROMOTED Vercel deployment, that the deployment ID or SHA is authentic, or that the builder produced the claimed bytes**. The endpoint can return the same stale or misleading manifest twice, and the alias can change between or immediately after reads. An authenticated Vercel/source/build trust chain and appropriate revocation handling remain necessary; no game, advertisement or content safety is established. The local timeout bounds waiting, not synchronous work or resource release by an uncooperative transport. `gh` and the HTTPS network stack must be trusted and correctly configured; no bearer credential is passed as a command-line argument.

Tests use simulated HTTP/`gh` for changes, malformed inputs, timeout and abort. A separate local production-mode Next server with **fictional** deployment ID and the source commit `9aa8122f888aa1fba672ba28ebf89e84dcf95e65` returned the same 468 entries as six read-only real GitHub source requests; the public endpoint was **not** queried by this test. [Sigstore's message verifier](https://github.com/sigstore/sigstore-js/blob/813a4d39e281338d68352e29030a7415d40e3eaa/packages/verify/src/bundle/message.ts) compares a digest and also verifies a signature using a key. This diagnostic compares data only; it does not use Sigstore, verify signatures or copy code.

### Experimental parent suggestion confirmation coordinator

`lib/family-curated-suggestion-view.js` is an **unwired** bridge between an independently verified labeled catalog page and the review-aware suggestion adapter. A host supplies a verified enabled account context and parent-owned link/version read under user RLS. The coordinator accepts a selection only from the current ready page, captures the link and review tokens, displays a plain-text preview, and dispatches only after an explicit `confirm()`. It clears previews on page, account or link hints and refuses stale local captures and duplicate in-flight confirmation. It does not optimistically add a suggestion, silently refresh tokens, retry a mutation or schedule a fence. `confirmed` means the RPC returned successfully and may represent an existing-row no-op; it does not mean the player saw, played or liked the game.

If the RPC outcome is uncertain, including abort after dispatch, `confirm()` returns the adapter's `unknown` result and explicit `reconcile` method and permanently closes the coordinator. The caller must retain that result, reverify the original account/link and deliberately fence before attempting again; fence success is **not** evidence that the original suggestion committed. A fence can invalidate other outstanding confirmations for that link, and a response can be lost after a commit. Reload or losing the returned handle is not solved by this in-memory coordinator; a production integration must design safe recovery and not retry automatically. No deadline, persistence, UI, actual auth/link subscriptions or cross-device detection is included. Hints may be lost, old data already shown cannot be recalled and the SQL must recheck review and link tokens. The catalog and content can change; sample approval is not a safety guarantee.

[TanStack Query's optimistic update guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/optimistic-updates.md) illustrates temporary UI state while mutations are pending. This design intentionally avoids an optimistic success or automatic retry because a lost response does not establish whether the server committed. It does not use or copy that implementation. Tests cover reentrant invalidation, duplicate confirmation and stalled responses; an isolated PGlite/RLS test with real Supabase request builders and simulated HTTP covers stale-review rejection and a committed suggestion whose response is lost, followed by explicit fencing. No live Supabase, browser UI, real accounts or production SQL was used.

### Optional retry-safe suggestion-version fence draft

`supabase/drafts/family_suggestion_version_fence.sql` adds an **isolated draft**, not a migration. Its authenticated parent-scoped RPC locks both progress profiles in UUID order and the link, checks the caller and current parent progress epoch, then rotates the link's suggestion version only if it still equals the captured version. If already different it does not change the newer version. A removed link returns `false`; a current link returns `true` after the supplied old version has been fenced. Neither outcome tells whether an earlier recommendation committed, removes that recommendation, guarantees live content safety, or replaces an independent refreshed read. A malformed or unauthorized request fails. This version-specific fence coexists with the older broad fence and is not automatically wired into the suggestion coordinator.

`lib/family-suggestion-version-fence.js` supplies a user-scoped experimental adapter. An explicit retry of the **same** user/epoch/link/version tuple is safe against rotating a later suggestion version, subject to the draft's token uniqueness assumptions. No automatic retries, journal, new UI, background task, or production access are supplied. A host must durably capture and protect that tuple **before** dispatch if reload recovery is required, reauthenticate and revalidate account/link, handle consent disablement or link removal, prevent cross-account use, and avoid retrying with a newly read version. Storage failure must prevent dispatch; storage tampering, multiple tabs/devices, stale captures, token re-use, retention and privacy need a separate design. A pending or failed fence still has unknown outcome; a successful fence doesn't prove rollback and must be followed by a fresh RLS read and a new user confirmation. Existing broad fences can still rotate a later version. Random UUID uniqueness is assumed, not an absolute proof. This work alone does not solve reload recovery.

[Gami.Fied's idempotency design](https://github.com/gami-fied/gami.fied/blob/45ff7123754d98d1226d138074c519ec79406ca2/docs/idempotency.md) uses durable unique idempotency keys to prevent repeating an event. Here the fence is conditional on a captured version; it is **not** an idempotency key for creating suggestions or a durable request-result log. PGlite/RLS and mocked Supabase tests cover repeated fences, authorization, missing links and abort; real PostgreSQL tests observe lock waits in both recommendation/fence orders and verify duplicate old fences do not rotate a newer version. They do not cover real client persistence, cross-device recovery or a live Supabase environment.

### Experimental local suggestion recovery journal

`lib/family-suggestion-recovery-journal.js` is an **unwired** IndexedDB building block, not a working recovery flow. It stores only canonical parent user UUID, progress epoch, link UUID, suggestion version and a random operation UUID in one same-origin account/link record. A `readwrite` `add` rejects a competing reservation for that key; it returns success only when the transaction completes, not merely when the request succeeds. `read` validates the full stored record. `release` reads and compares all fields in the same transaction before deleting, so an old handle cannot delete a replacement record. Invalid or corrupt records and storage errors fail closed; they are not automatically erased. The journal never stores game ID/title, email, access tokens, child identity or recommendation payload. It does not make network calls or auto-retry.

An eventual host would need to reauthenticate and read the correct parent link under RLS, reserve **before dispatch**, fence the original captured version and resolve uncertainty before deleting the record, coordinate all tabs and asynchronous fence calls, refresh version/review data, and require a new explicit confirmation. This module itself cannot enforce those steps: `release` is an unsafe primitive if called early. A second tab may begin a fence while another tab releases a record; a delayed old fence can invalidate an action using the same old suggestion version, even if the record has been replaced. Hosts must coordinate these operations rather than treating the record as a complete lock. Older broad fences remain able to invalidate a newer version. There is no account/consent lifecycle handling, stale-entry recovery policy, retention policy, deletion UI, durable permission check or actual linkage to PR #190; do not wire it into production yet.

IndexedDB is origin- and browser-profile-scoped, may be evicted, cleared, unavailable, partitioned or tampered with by same-origin code; transaction completion is not a guarantee of crash-proof persistence and cannot coordinate other browsers/devices or an application path that bypasses this journal. It contains sensitive linkage identifiers even without a game payload; shared-device privacy, access, retention and deletion require explicit product/security review. A journal entry is not authority, proof of a server commit or evidence of rollback. A host must fail closed when storage is missing/uncertain and must not automatically recreate or retry a suggestion. Random operation UUID uniqueness is assumed. The journal does not solve storage loss or reload recovery by itself.

The [idb library's transaction guidance](https://github.com/jakearchibald/idb/blob/654c746bef13f9fe7f5871e03ac58015cebace5a/README.md) notes that transaction completion, not an individual request's success, signals commitment and that waiting for network work can let a transaction close. This implementation uses native IndexedDB callbacks and never waits for network inside a transaction; no idb code is copied. Automated `fake-indexeddb` tests cover competing reservations, reopen, malformed rows, transaction abort, blocked open and stale deletion. A separate temporary Chromium smoke test exercised two tabs, reload and compare-and-delete on a local same-origin server. These do not establish disk durability, privacy guarantees, real multi-device behavior or production Supabase integration.

### Experimental explicit journal recovery

`lib/family-suggestion-recovery.js` is an **unwired**, opt-in coordinator for the prior journal and version-fence prototypes. A trusted host supplies a server-verified account, epoch and RLS link snapshot, a user-scoped client, the journal, a caller cancellation signal and Web Locks. It acquires an exclusive account/link lock, rereads the journal, explicitly fences the **original** captured version, and only after a successful response compare-deletes that exact entry. It sends no recommendation and does not resume or retry a mutation. The returned `fenced` status does not say whether the earlier recommendation committed, and a fresh server read plus a new confirmation is mandatory. Missing journal means only `missing`, never proof that no request was sent. Changed account/epoch, errors, aborts or unknown outcomes cannot be treated as successful recovery.

This is not an end-to-end solution: the existing suggestion view and journal reservation do not acquire this lock. **Every** cooperating dispatch, recovery and cleanup path would have to use the same lock for this approach to coordinate; other tabs, devices, code paths and browser profiles can bypass it. A crashed tab can release its Web Lock while a server operation remains in flight; conditional fencing, server locks, fresh versions and conservative recovery still matter. Web Locks may be unavailable or storage evicted/cleared; the journal and link identifiers remain vulnerable to same-origin code and local privacy concerns. A successful fence followed by a failed or interrupted delete leaves the entry for later reconciliation; identity changes during a completed delete may result in an `unknown` return with no entry, so missing cannot unlock automatic retry. The host must independently verify identity, manage lifecycle/retention, handle storage loss, and never assume a fence undoes a committed suggestion. No production SQL, scheduler, real subscriptions, account handling, UI or browser integration is provided.

[TanStack Query's persisted mutation documentation](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) illustrates resuming persisted work; this prototype deliberately does the opposite for an uncertain recommendation and fences instead of replaying it. No TanStack code was copied. Automated tests use fake IndexedDB, a simulated lock manager and mocked RPC, including concurrent recovery, identity changes and a late aborted response. These are not evidence of real Web Locks behavior or cross-device correctness.

### Real-browser recovery coordination tests

The optional `tests/family-suggestion-recovery-browser.test.js` exercises the unwired coordinator with **real Chromium Web Locks and IndexedDB** on a temporary local HTTP origin. Run it with a separately installed Chromium: `FAMILY_TEST_CHROMIUM=/path/to/chromium node --test tests/family-suggestion-recovery-browser.test.js`; some Linux installations also need their shared-library search path configured. `playwright-core` is a development dependency; the test does not download a browser. Without the environment variable the tests are explicitly skipped. It serves only the local prototype modules on a loopback-only ephemeral port and uses fictional UUIDs and mocked RPC, with no Supabase or public requests.

The test uses two pages in one browser context to confirm a second cooperating recovery waits while the first holds the lock, then sees a missing journal after successful fencing and release. It also checks reload persistence, an independently isolated browser context, cancellation while queued, and an aborted in-flight fake fence whose late response does not delete the journal. Waiting is based on the actual Web Locks queue, not timing guesses. [Playwright's browser-context isolation documentation](https://github.com/microsoft/playwright/blob/5c5b53596461a77ffcd50de8bd50e61eb3202afe/docs/src/browser-contexts.md) explains the separate-profile model used for this isolation check; no code was copied.

These tests do **not** make the workflow production-ready: account/link verification and RPC are simulated; dispatch does not participate in the lock; browser crashes, eviction, storage tampering, stale cross-device state, real server commit ordering and loss of a journal remain unsolved. Chromium is only one browser, and separate browser contexts do not test real devices or deployed Supabase. A missing journal remains insufficient evidence that no request was sent.

### Unwired guarded suggestion send

`lib/family-suggestion-guarded-send.js` composes the previous prototypes into a separate **experimental** send function, not yet connected to the existing page or suggestion view. The trusted host must provide a freshly server-verified account, parent link, current suggestion version and reviewed selection, plus an invalidation-aware signal. With explicit confirmation, this function takes the same account/link Web Lock as recovery, checks the full captured snapshot, commits a journal reservation, then dispatches exactly once. On a successful RPC it conditionally fences the captured version before compare-deleting the journal entry. A confirmed response may still be an existing-row no-op; it does not mean the recipient saw or played the game. If reserve fails, no mutation is sent. Abort, stale context, uncertain write/fence or cleanup failure returns an unknown outcome and must not cause automatic replay. A reservation may remain even if no mutation was sent; the host must use explicit recovery and refresh before a new confirmation.

This is not yet a production workflow. The original suggestion view still bypasses this coordinator; every cooperating sender, recovery and cleanup operation must consistently acquire the same lock. The accessor is a host assertion, **not** authentication or live verification. Missing/evicted/tampered IndexedDB cannot prove no prior write, storage is not guaranteed crash-durable, and Web Locks cannot control different profiles/devices or noncooperating clients. Broad older fences, crashes after a server request, late callbacks, account/consent changes without notifications and offline behavior still require a full integration design. The guarded function deliberately does not invoke the older broad-fence reconciliation handle returned by its adapter. SQL must be independently deployed and authorized; a browser journal is not authority, a committed write cannot be undone by fencing, and catalog review does not guarantee game or ad safety.

[TanStack Query mutation scopes](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md#mutation-scopes) serialize mutations sharing a scope; this prototype instead uses an origin-scoped browser lock and does not automatically resume or retry. Tests cover storage failure, invalidation, uncertain and late responses, duplicate send and explicit recovery; an isolated PGlite/RLS test with simulated HTTP covers a committed suggestion with a lost response. An optional real Chromium test holds the Web Lock across guarded send and a waiting recovery, using fictional accounts and mocked RPC. None verifies real Supabase, other devices, crash durability or production deployment.

### Opt-in guarded suggestion view composition

`createGuardedCuratedSuggestionView` is a separate, still **unwired** factory combining the existing explicit preview/confirmation view with the journaled guarded sender. It requires both a Web Locks implementation and journal and never falls back to the legacy sender. It captures the account, selected link/version and exact reviewed page item before confirmation; subscription hints or changed snapshots invalidate the local selection. After guarded dispatch it closes the view for every returned outcome, including successful fence or an unavailable reservation, so the host cannot use the old selected link version. The host must reverify and refresh before constructing a new view. An unknown outcome requires explicit independent `recoverSuggestion` using a freshly verified original account and link; unlike the legacy view, the guarded result does **not** expose the old broad-fence reconciliation handle. A confirmed RPC can be a no-op, not evidence the player saw or played a game.

[TanStack Query's invalidation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-invalidation.md) distinguishes marking data stale and refetching. This view conservatively closes rather than automatically refetching or resending, and does not use TanStack Query code. Tests cover explicit confirmation, pending journal, identity/page invalidation during reserve, uncertain outcomes and explicit recovery. An isolated PGlite/RLS test with fake HTTP exercises the guarded factory and verifies an existing suggestion can be a no-op. Existing Chromium tests cover the underlying guarded sender and recovery, not this factory's UI.

The old `createCuratedSuggestionView` remains a separate legacy experiment and **bypasses** the journal and version-specific fence. Neither factory is connected to a real UI, actual subscriptions, verified session, production Supabase or deployed SQL. Cross-device requests, browser storage loss/eviction, unsafe journal cleanup, browser crashes, missed events, noncooperating paths and incomplete privacy/retention policy remain blockers. The factory's `verified` assertion only mirrors host-provided state; it is not authentication or content-safety verification. A missing journal does not prove no prior write, and no outcome permits automatic replay.

### Development-only guarded confirmation demonstration

The existing `/family-catalog-demo/` now includes a separate interactive guarded-confirmation panel, gated by `NODE_ENV=development`, `FAMILY_PROGRESS_DEMO=1` and a non-production Vercel environment. Its 12-language UI demonstrates preview, explicit confirmation, a simulated response lost **after a fictional write**, and explicit recovery without replay. It uses `createGuardedCuratedSuggestionView` and `recoverSuggestion` with an isolated in-memory journal and RPC mock, fictional UUIDs, no game URLs, and a demo-prefixed Web Lock. It does not connect to Supabase, authenticate accounts, persist the journal or transmit a recommendation. Reload resets all demonstration state; this intentionally does not demonstrate durable recovery. A response-lost simulation may already have recorded the fictional action; the UI labels it unknown and blocks another preview until recovery. The sample is independent of the other review simulation on the page.

[The TanStack Query mutation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) illustrates distinct pending, error and success states. This demo shows pending and unknown separately and requires explicit recovery rather than automatically retrying. No library code is copied. Local Chromium checks exercised 12 languages at 390, 768 and 1366 pixels (cancel, normal confirm, lost response and recovery), and an axe scan of the panel in Vietnamese, English and Arabic reported no violations. These were local mocked workflows, not accessibility certification, real-device tests, cross-device recovery or live Supabase verification. A local production-mode server returned 404 even with the demo flag set.

This demo does not settle the previously documented blockers: IndexedDB eviction, crash durability, real authentication/consent, cross-device coordination, content safety, stale events, production deployment and the legacy unguarded factory. The isolated mock stores no real account, child or game information.

### Studio session ordering fix

The account/Studio/Admin/Funding client now uses `lib/studio-auth-observer.js` to subscribe before starting its initial session read, ignore a bootstrap result or error if any newer auth event has arrived, and discard queued loads when another event supersedes them or the component unmounts. Auth callbacks only update local state and schedule Supabase reads after the callback, rather than making awaited Supabase calls while an auth lock may be held. The UI immediately clears loaded history, publication observations, admin registrations and PR head data on session events, and refuses to start a load for a different current session user. The existing generation checks still prevent old in-flight reads from applying after a session event. This fixes UI ordering; a session user is not an authorization proof, and existing server authentication and RLS remain required. Already-sent mutations cannot be rolled back by changing the session, and this does not solve every possible race in unrelated form actions.

[Supabase auth-js source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/auth-js/src/GoTrueClient.ts) notes that calling session/user methods during certain authentication notifications can deadlock while initialization or a client lock is held. The helper defers data loading and has unit tests for a delayed bootstrap, rapid account/sign-out events, synchronous subscription notification, cleanup and stale errors. These tests use simulated auth events; they do not verify live OAuth, other-device revocation or production deployment.

### Studio mutation responses after account changes

The shared account/Studio/Admin/Funding component now captures a local action fence bound to the current user identity and a monotonic identity revision. Changing accounts, signing out and back in (including back into the same account), or unmounting invalidates old action callbacks; a token refresh for the same user does not erase an in-progress draft. After a real identity change the component clears account-specific unsaved Studio/Funding fields, review notes, credentials and messages. Pending old responses no longer overwrite the new account's draft, feedback or busy state. Admin create/manage PR actions also recheck the local fence and the session user ID after asynchronously obtaining the token and before dispatch. The normal server-side admin verification and RLS are still mandatory.

[TanStack Query's consecutive-mutation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md#consecutive-mutations) notes asynchronous mutations can finish out of invocation order. The UI fence suppresses stale local updates, not server operations; it cannot cancel a write already sent, guarantee the user observed its outcome, prevent requests after an undetected identity change, or establish authorization. In particular, a GitHub/Supabase operation may succeed after sign-out and must be reconciled through the existing server workflow; the UI must not infer rollback or automatically retry. `reconcileSubmission` and publication reads retain their separate generation checks.

Tests simulate identity switches, sign-out/re-login to the same account, stale completions and unmount; structural checks cover the PR pre-dispatch identity check. A local Chromium run used intercepted fictional Supabase responses: account A submitted, signed out, account B signed in and started a new draft, then A's old response arrived; B's draft and feedback remained unchanged. No real OAuth, Supabase write, GitHub PR or live deployment was involved.

### Studio list loading follows the latest request

The shared account/Studio/Admin/Funding client previously counted all outstanding list loads. If a superseded request hung after an account change, a completed newer request could not clear the spinner. Since list results already use a latest-generation check, loading now follows that same generation: auth changes immediately mark loading, the latest load alone can end it, and late older responses cannot modify the newer result. Thrown exceptions from the current load set the relevant existing error state rather than leaving an unhandled promise or an indefinite spinner. This does not cancel old network requests or impose a timeout on the current request; a current request can still hang, and `check-publication`/reconciliation retain their own generation checks. Authorization remains enforced server-side, not by this presentation state.

[SWR's request handling](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts) discards obsolete revalidation results when newer work supersedes them. This component uses its existing generation mechanism, not SWR code. Structural tests check the loading rules. An optional reproducible Chromium regression (`tests/studio-session-loading-browser.test.js`) runs against a local Next server configured with a dummy `https://project.invalid` Supabase origin, intercepts all fake API requests and blocks other external requests. It holds account A's list response, signs out and signs in as fictional B, verifies B's list appears without waiting for A, then releases A and checks A cannot overwrite B. The test requires `FAMILY_TEST_STUDIO_URL=http://127.0.0.1:<port>` and `FAMILY_TEST_CHROMIUM` and is skipped otherwise. It does not test real accounts, OAuth, Supabase, external writes or deployed production.

### Bounded Studio list reads

Studio, Admin and Funding list refreshes use a 20-second client-side deadline for the entire refresh, with an AbortSignal forwarded to paginated Supabase reads. A newer refresh or account change cancels the old local wait; late results are ignored. Timeout notices and retry buttons are localized in twelve languages. This is inspired by [TanStack Query's cancellation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md). Cancellation depends on the transport and does not guarantee that the server stopped processing a request. Browser timer throttling can delay the deadline. Mutations are not timed out by this mechanism. Browser regression tests intercept a fictional Supabase endpoint; they do not verify live OAuth or production data.

### Publication observation refresh

A failed read of saved publication observations now has its own localized error and retry, rather than silently looking like there were no checks or reporting that submissions failed. While a list refresh is in progress, publication checking and reconciliation are disabled and guarded in their handlers; beginning a newer refresh clears obsolete in-progress feedback. Results invalidated by a newer generation remain ignored. This prevents an older observations read from overwriting a check started during that read; it does not cancel an already-sent server operation. TanStack Query's [optimistic updates guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/optimistic-updates.md) discusses avoiding overlapping refetches that overwrite newer state. Browser coverage uses an intercepted fictional endpoint, not a live production verification.

### Studio submission feedback and refresh

The Studio form's submission feedback is independent of the list-read error. If a successful insert is followed by a failed list refresh, the success remains visible and a separate list error offers a read-only retry; retry does not resend the submission. This separation follows the distinction between mutations and subsequent query invalidation described in [TanStack Query's source documentation](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/invalidations-from-mutations.md). It does not resolve an ambiguous network failure of the insert itself or guarantee exactly-once writes. Local browser tests intercept a fictional Supabase endpoint.

### Uncertain Studio submissions

A failed or thrown insert response is conservatively presented as an unknown outcome, not proof of failure. The draft remains in memory and the user can refresh the list without resending; the notice explains that the list may not update immediately. This deliberately treats even definitive validation failures conservatively. A list read cannot prove that an outstanding insert will never commit, and a manual resend can still create duplicates. There is no durable idempotency key or cross-reload recovery. Stripe's [client retry documentation](https://github.com/stripe/stripe-node/blob/69bde36b597a4aaf071308257e269f62d420c843/README.md#network-retries) describes restricting retries to safe requests and using idempotency keys where appropriate; no Stripe service or automatic write retry is introduced here. Browser coverage uses a fictional intercepted endpoint, not production.

### Uncertain Funding submissions

Funding round creation and interest registration now present failed or thrown insert responses as unknown rather than asserting failure, and retain entered fields. An admin can refresh the rounds list without resending; interest registrants are advised to ask an admin before deciding to retry. No automatic write retry is added. A list read cannot prove an outstanding write will not later commit, and manual retries may still cause duplicates; existing database uniqueness for an account/round is not a general idempotency protocol. Notices are in-memory and can be replaced by another action for the same form or cleared on account change/reload. This follows the conservative retry principle noted in [TanStack Query's mutation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md#retry). Funding remains interest-only, with no payments. Browser tests intercept fictional endpoints and do not verify production writes.

### Funding feedback isolation

Interest feedback is tracked separately per round, and independently of the admin round-creation feedback. Refreshing the round list does not clear those messages; a message remains on its card if that round closes. The state is cleared on identity change and is not persisted across reloads. A deleted or inaccessible round cannot display its card message, and retrying the same operation can replace its earlier warning. The design draws on [TanStack Query’s source guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/optimistic-updates.md) describing individually tracked mutation variables; this UI does not use TanStack Query or provide durable idempotency. Browser tests use fictional intercepted Supabase responses.

### Checking an uncertain interest registration

For an uncertain interest registration on an open round, the user can explicitly request a read of at most one registration ID filtered by their account and the round. Existing RLS remains the authorization boundary; only the existence is shown, not contact or message content. A found row does not prove its details match the most recent submission. An absent row is a point-in-time observation and does not prove a prior in-flight write will not commit, nor that resubmission is safe. Errors are distinct from absence. The local read has a bounded wait and is invalidated on account change/unmount; cancellation does not guarantee server-side cancellation. Results and warnings are memory-only. [Supabase's RLS documentation](https://github.com/supabase/supabase/blob/9140cc71a49e5d90fd83ce740655bb5c661ec2ff/apps/docs/content/guides/database/postgres/row-level-security.mdx) describes `auth.uid()`-based select policies; the client filter is not an authorization substitute. Tests intercept a fictional endpoint; they do not verify live RLS or production writes.

### Uncertain admin PR operations

After a create/manage PR request has been dispatched, an unsuccessful, malformed or missing response is presented as an unknown outcome rather than proof of failure. Admins are instructed to inspect the submission and GitHub PR and update status before deciding what to do next. On an uncertain manage response, the locally held merge head is discarded; a fresh status sync is required before the merge button can be used again. These checks are conservative, including on definitive errors, and do not automatically retry a write. They do not cancel an already-sent request or guarantee exactly-once execution. The distinction between safe retries and idempotent operations is also discussed in [Stripe's client source documentation](https://github.com/stripe/stripe-node/blob/69bde36b597a4aaf071308257e269f62d420c843/README.md#network-retries). The local browser test intercepts fictional Supabase and PR requests; no GitHub operation is executed.

### Uncertain admin rejection

The admin rejection RPC reports an unknown outcome if its response fails or throws, retains the reason, and offers a list-only refresh. A later successful read is a point-in-time observation and does not prove an earlier request cannot still complete. A confirmed rejection remains acknowledged even if the subsequent list read fails, and list errors offer a separate read-only retry. The warning is conservative even for definitive errors, and does not implement idempotency or automatic write retries. [Supabase's PostgREST builder source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestBuilder.ts) distinguishes retries for idempotent read methods from writes. Browser tests use fictional intercepted endpoints; no real admin rejection is performed.

### Synchronous action gate

The shared busy actions in one Studio/Admin/Funding/account component use a synchronous in-memory gate in addition to disabled buttons. Overlapping calls are dropped, not queued; completion releases the gate, and an identity change or unmount invalidates the previous gate. A stale release cannot unlock a newer account's action. This is informed by [TanStack Query's mutation scope guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md#mutation-scopes), which explains that mutations can otherwise run in parallel; unlike its serial scopes this gate does not queue requests. The gate does not cancel an already-sent write, coordinate tabs/devices, survive reload, handle ambiguous outcomes, or replace server-side idempotency and authorization. Interest checks and the publication/reconciliation actions are separately guarded, not covered by this shared-busy gate. Publication checks record observations and reconciliation can update submission state; they are not read-only operations. A mocked browser test dispatches two submit events in the same turn; it does not perform real production writes.

### Per-submission publication and reconciliation gate

Publication verification and reconciliation can write server-side observations or submission status. A local per-submission gate drops overlapping attempts for the same item while allowing independent items to proceed, and both controls remain disabled while that item's request is in flight. Identity changes and unmount invalidate stale releases. This complements the generation fence that ignores obsolete results, an approach also seen in [SWR's mutation source](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/mutation/index.ts); unlike the SWR code, this gate drops overlaps instead of only discarding older results. Neither mechanism cancels an already-sent operation, coordinates other tabs or devices, provides a deadline for writes, or guarantees server-side idempotency. A stalled request can keep that item's controls disabled until the component or identity changes. Browser tests use fictional intercepted endpoints.

### In-flight publication status during refresh

An in-flight publication check or reconciliation keeps its corresponding localized progress label visible and both per-item controls disabled across a list refresh, even when refresh clears the previous result or loads an older saved observation. The existing generation fence still discards results invalidated by the newer refresh; the progress label disappears when the local operation settles, without presenting its obsolete result as current. This separation of in-flight and accepted-result state is informed by [SWR's mutation implementation](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/mutation/index.ts), which tracks mutation status and suppresses older results. The operation can still be stalled, can still complete server-side after its result becomes obsolete locally, and is not canceled by a refresh. Browser tests use fictional intercepted endpoints.

### Results superseded by a Studio refresh

When a publication verification or reconciliation finishes after a newer list refresh invalidated its local result, Studio shows a localized item-level notice rather than silently dropping the result. It says the request may have completed and asks the user to check status again; it neither claims success nor automatically repeats the operation. For reconciliation, its own post-success refresh is recognized as expected rather than treated as superseding the action. The notice clears when a new action on that item starts or the account changes; it is in-memory and cannot appear when the item is no longer displayed. This is informed by [TanStack Query's invalidation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-invalidation.md), which marks outdated query state as stale. A fresh read is still a point-in-time observation, not proof that outstanding work cannot complete later. Browser tests use fictional intercepted APIs and perform no production writes.

### Reusing a Studio submission PR

Before creating or recovering a deterministic Studio PR, the GitHub App now reads the branch head SHA and checks both catalog entry and Vietnamese description against the submission at that same immutable commit. It checks the returned PR's repository, base, head branch and SHA, and requires the canonical PR body to match the submission and an embedded admin UUID. A retry by a different admin preserves the original recorded admin ID rather than replacing it. A mismatch requires manual review and does not finalize the PR in Supabase. This is informed by [GitHub CLI's PR creation source](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/create/create.go), which checks for an existing PR by head and base. The body check is not independent proof that an embedded UUID was authorized; the initial route still verifies the caller, and authorization/audit remain server responsibilities. This is not a full diff or safety review, does not prevent later branch changes, and does not prove production deployment. Tests mock GitHub API responses; no real PR or data is created by them.

### Conflicting GitHub decision comments

On a PR close or merge retry, the GitHub App now regards a bot comment as an idempotent match only when its complete body exactly matches the requested decision, admin ID and note. It scans bounded comment pages for conflicting or duplicate matching markers rather than stopping at the first one. If the note differs, comments are duplicated, the response is malformed or the scan limit is reached, it does not edit or post another comment and returns `commentFailed`; the existing admin UI warns that GitHub needs manual repair while the route still attempts to synchronize the PR outcome and note to Supabase. Thus a completed merge/close is not misreported as undone. [GitHub CLI's PR comment source](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/comment/comment.go) shows comments as separate GitHub operations; this implementation deliberately does not silently edit history. The read-then-post sequence is not atomic, cannot guarantee exactly-once comments under concurrency, and does not repair already divergent data. Tests use fictional GitHub responses; no real PR comment or production write is made.

### Local migration for distinct approval notes

The previous approval-note index admitted only one approval note per submission, so a later distinct note or another admin's note could be silently discarded while the GitHub operation succeeded. The new **repository migration, not applied to production**, removes that restriction and replaces the synchronization function: after the existing status update acquires the submission row lock, it appends each distinct trimmed note per admin while suppressing exact retries by that same admin. This uses a row lock rather than indexing the full note, avoiding B-tree size failures for long Unicode text. The [PostgreSQL source documentation](https://github.com/postgres/postgres/blob/39d17107d472e98f82907e54eae7a007595077e1/doc/src/sgml/mvcc.sgml) describes concurrent updates waiting on the prior updater. Isolated PGlite tests cover owner/admin visibility, authorization, migration of existing rows, exact retries, different actors, distinct notes and long text. An optional local PostgreSQL multi-session test covers concurrent same/different notes and rollback. The migration cannot restore notes already discarded before deployment; exact same-admin repeats are intentionally represented once, and this is not an audit log of every attempt. It does not automatically repair GitHub comment conflicts. Review, backup and an explicit deployment plan are required; no production database, SQL migration or data was touched.

### Generated Studio branch integrity

Before creating or recovering a Studio PR, the GitHub App now requires a single-parent, single-commit generated branch whose parent is an ancestor of a pinned current `main` head. It asks GitHub's compare API for exactly the two expected modified paths, then reconstructs the expected catalog and Vietnamese translation files from the immutable parent and checks both head file contents exactly. Extra files, altered unrelated content, multiple-parent history, an unrecognized base, malformed comparisons or missing data fail closed for manual review. This intentionally rejects recovery of branches that admins have subsequently edited or extended; those cases require manual investigation, not automatic regeneration. [GitHub CLI's PR diff source](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/diff/diff.go) informed the need to inspect changes rather than relying only on PR metadata. The check trusts GitHub API responses, occurs at creation/recovery time only, cannot prevent later changes to the branch, does not verify game safety or deployment, and does not replace manual GitHub review and reviewed-SHA merge safeguards. Tests simulate GitHub responses and use no real PR writes.

### Already-open Studio PR claims

The admin create-PR route previously returned an already-open stored PR URL before running branch/body checks. It now verifies the existing GitHub PR and the generated branch before returning that URL, and does not re-finalize the existing database record. A stored open PR requires the exact same canonical URL and an open GitHub PR; a missing branch or missing/different/closed PR fails closed without creating a replacement. New `pr_creating` claims still create or recover and then finalize after validation. The design references [GitHub CLI's existing-PR discovery](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/create/create.go) and deliberately adds strict matching rather than silently creating another PR. The normal verified-admin and database authorization checks remain in the route. Tests use fictional GitHub responses and isolated SQL; they do not call GitHub or production Supabase. This is a point-in-time check and cannot prevent later GitHub changes or replace manual review and status synchronization.

### Bind admin PR responses to the selected PR

Before accepting a successful manage-PR response, the admin UI now requires the exact canonical PR URL selected on the card, a recognized state, a valid head SHA and a boolean comment-failure flag. Missing or mismatched data is treated as an uncertain outcome, clears the locally reviewed merge head, and requires status inspection rather than presenting the response as success. This client sanity check is not authorization, does not prove the data is genuine, and does not cancel a server operation. [GitHub CLI's merge implementation](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/merge/merge.go) illustrates selecting a specific PR and matching a head commit; the server's existing verified user, PR identity and expected-SHA checks remain authoritative. Browser coverage intercepts fictional responses; no real GitHub operation is performed.

### Publication verification across a changing alias

The production publication verifier now reads the canonical manifest both before and after verifying the merged GitHub PR and commit ancestry. It requires the same production/main SHA and matching game fields in both observations before returning `verified`; a changed or mismatched second observation or an unavailable second read now returns an error rather than recording an observation. Each read is no-store and bounded by the fetch signal. This is informed by [Vercel CLI's alias/deployment lookup source](https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/util/alias/get-deployment-by-alias.ts), which treats deployment resolution as an explicit operation. Two matching reads are still only point-in-time observations: the alias can change immediately afterwards or change away and back between reads, and the manifest metadata is self-reported rather than signed attestation. This does not authenticate Vercel's deployment metadata independently. Unit and lifecycle tests use fictional manifests and GitHub responses, not live production verification.

### Inconclusive publication observations

When the second manifest differs from the first, the verifier now returns an error rather than a negative publication observation. The Edge Function already refuses to persist any observation when the canonical verifier errors; the UI shows its existing verification-error state and does not automatically retry. A first observation that clearly fails the existing publication criteria still returns unconfirmed. This distinction follows the general separation of query failures from query data in [TanStack Query's retry guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-retries.md); no retry library or automatic retry is added. Two matching reads are not signed attestation and cannot rule out an alias changing between or after them. Tests chain the verifier and Edge handler through fictional responses, without production access.

### Ordering overlapping publication checks

The check-publication Edge Function now uses its request start time for both positive and negative observations, while still validating a positive verifier's completion timestamp. The existing database upsert accepts only a strictly later timestamp and returns the stored row, so a delayed older request cannot replace a newer-started result merely by completing later. The displayed time is the start of a new check (older records can still reflect the previous completion-time convention). [PostgreSQL's INSERT source documentation](https://github.com/postgres/postgres/blob/39d17107d472e98f82907e54eae7a007595077e1/doc/src/sgml/ref/insert.sgml) describes conditional conflict updates; the existing RPC separately reads the retained row when an update is not applied. Ordering depends on Edge instance clocks and millisecond timestamps: clock skew, ties, mixed old/new function versions, checks spanning actual deployment changes, and an alias changing afterwards remain limitations. This is not global serialization or deployment attestation. Simulated overlapping Edge requests and local PGlite RPC tests do not exercise a deployed function. The Edge Function must be deployed separately for production to use this change.

### Bounded production manifest reads

The publication verifier now accepts only successful, non-redirected JSON responses and reads each manifest as a stream with a 256 KiB decoded-body limit, fatal UTF-8 decoding and JSON parsing. A bad content length, oversized stream, wrong media type or invalid content is an error rather than a negative observation; the response body is cancelled on failure. The fetch retains its existing 12-second abort signal and no-store/redirect policy. This is informed by [Undici's Fetch implementation documentation](https://github.com/nodejs/undici/blob/abf04ed5faa7112697ca79e6fe88f0b40a9d99bb/docs/docs/api/Fetch.md), which exposes standard Response body consumption. Bounds apply to this manifest consumer, not all HTTP calls; timeout behavior depends on the fetch implementation honoring abort, and this is not deployment attestation. Tests use local Response streams and fictional hosting data; no production endpoint was contacted.

### Malformed publication data is inconclusive

A manifest must contain a deployment object with nonempty environment/branch and full SHA, and an explicit game field that is null or an object with all expected string fields. A null game or a well-formed mismatch remains unconfirmed; absent or malformed fields instead fail the check so the Edge handler does not store a negative observation. Unknown PR or comparison states and a merged PR without a valid merge SHA are likewise errors, not negative evidence. This applies validation-at-boundaries principles illustrated by [Ajv's JSON validation guide](https://github.com/ajv-validator/ajv/blob/f177fe323420ccb23e1a79445fd470cbf80aee7c/docs/guide/getting-started.md), without adding the library. It is structural validation only, not authentication of the manifest or proof of deployment. Tests simulate the verifier and Edge handler; production has not been queried or changed. Local or misconfigured deployments with blank build metadata now report unavailable rather than unconfirmed.

### Bind invitation preview to the captured recipient

The experimental invitation-preview RPC now requires the expected authenticated user, progress epoch, and invitation version, and checks the recipient profile in the same SQL statement that returns the creator's nickname. Its unwired client passes the captured fields. A changed account, opt-out/re-enable, or invitation-version change before the query executes therefore rejects the stale preview. This follows the principle in [OWASP's Authorization Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/560f4909c65fd272ee04b6c4e4b4c0c94e87f108/cheatsheets/Authorization_Cheat_Sheet.md) to validate access for each request. The check is a statement-time database snapshot: concurrent revocation after the snapshot or a response arriving after a local session change can still occur; a future UI must independently fence display, cancel on changes, and recheck before confirmation. A bearer code does not prove identity or guardianship. SQL and adapters remain drafts, not deployed or production-wired. The changed RPC signature requires coordinated migration/client review before any deployment; there is no backward-compatible old overload in this draft.

### Invitation preview display fence (experimental)

An unwired in-memory helper reads the recipient's RLS profile and requests the invitation preview using the captured user, epoch and invitation version. It clears visible data and aborts its local wait on context/lifecycle invalidation, suppresses out-of-order replies, checks context again before display, and bounds display by a short monotonic lease. The exposed snapshot includes only nickname, declared role and expiry, not the invitation code; the browser adapter and demo use only the same redacted display snapshot. This uses the same stale-request-discard principle found in [SWR's source](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts). The host must invalidate on all relevant events, including before invitation changes, on hidden/pagehide and resume, and render from the snapshot without retaining copies. Silent remote changes can remain visible until the lease expires, browser timers can be delayed, and abort cannot retract data already returned. The helper does not prove guardianship, authorize acceptance, guarantee immediate revocation, or replace server checks. The draft SQL signature from PR #225 is required, and neither the helper nor draft is connected to production.

### Browser lifecycle for invitation preview (experimental)

The preview has an optional browser adapter that invalidates on visibility changes, pagehide/pageshow, freeze/resume and offline/online, and refuses to preview while hidden, frozen or offline. Returning to the page does not automatically restore or refetch the preview; an explicit fresh request is required. It also checks current visibility and online hints when reading or requesting. This follows the lifecycle-transition discussion in the [WICG Page Lifecycle proposal](https://github.com/WICG/page-lifecycle/blob/5ea95470f9709bed5c01c91d1c5d4e03a40530e5/README.md), which notes that some termination paths do not deliver callbacks. Events and online status are hints, not guarantees: undetected transitions, sleep, silent remote revocations and cached copies cannot be ruled out. A host must still render only the current snapshot, invalidate on account/consent/invitation changes and protect the bearer code. No production UI or deployment is provided. Tests use synthetic lifecycle events and mock transports; they do not prove cross-browser lifecycle behavior.

### Fictional family invitation preview demo

The development-only `/family-invite-demo/` route demonstrates the preview adapter using a fixed fictional invitation, fictional accounts and an in-memory mock. It can hold a mock response, switch account, release the old response, and observe it being discarded; page lifecycle events also hide the preview. There is no real sign-in, storage of invitation codes, real family linking or acceptance, Supabase connection or external request. The route requires `NODE_ENV=development`, `FAMILY_PROGRESS_DEMO=1`, and a non-production Vercel environment and is not linked from navigation. Copy is provided in 12 languages. React's [useEffect documentation](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useEffect.md) discusses discarding stale asynchronous results during cleanup; the demo also uses the previously built generation and lifecycle guards. Optional Chromium testing runs against an isolated development copy, blocks external requests, and sends synthetic pagehide/pageshow events; it does not validate real browser lifecycle guarantees or production services.

### Invitation expiry as a display bound

The experimental invitation preview now also caps its in-memory display lease by the server-provided invitation expiry, using both a monotonic deadline and the device wall clock. Already-expired responses and wall-clock errors fail closed; a backward clock jump or a forward jump observed on snapshot read clears the view, and the expiry timer notifies subscribers. This is inspired by [Keycloak's token active check](https://github.com/keycloak/keycloak/blob/e9a0a9e9ead84a2f5aa2f40e8d770e5e228b27b1/core/src/main/java/org/keycloak/TokenVerifier.java), not by equating this display hint with token verification. The user's clock can be wrong, timers can be delayed and the rendered DOM cannot be retracted when a page is suspended; the server remains authoritative for expiration and acceptance. The change is limited to the unwired prototype and tests; no family SQL or production services are deployed.

### Explicit confirmation in the unwired invitation prototype

The core preview helper now has a separate `confirm(true)` operation that consumes its private preview and only dispatches an acceptance after an explicit confirmation and a fresh local account/epoch/lease/expiry check. It prevents overlapping calls within this instance, hides the preview immediately, and returns `unknown` rather than claiming success when the request fails or the context changes after dispatch. It does not automatically retry or expose the bearer code or link ID. This is informed by [Stripe's network retry documentation](https://github.com/stripe/stripe-node/blob/69bde36b597a4aaf071308257e269f62d420c843/README.md#network-retries): retries require appropriate idempotency, which this prototype does not claim. The browser adapter and fictional development demo now expose confirmation; they remain unwired to real accounts and production. A future host must actually show the exact preview, explain what is shared, obtain an affirmative user action, invalidate on all relevant changes, and design account-scoped recovery for unknown outcomes; a boolean is not proof of informed consent. The local guard does not coordinate other tabs or devices, abort cannot undo a server commit, and expiration/revocation must be enforced on the server. Draft SQL and the new helper are not deployed or production-wired; tests use mocks plus separately tested draft SQL, not a production end-to-end flow.

### Fictional confirmation demo

The development-only invitation demo now shows a plain-language sharing explanation, requires a checked agreement and a separate confirmation click, and simulates acceptance entirely in memory. If the fictional account changes while a mock confirmation is outstanding, the demo displays an unknown outcome instead of claiming success. The browser adapter gates confirmation on lifecycle eligibility, delegates to the guarded core, and treats a post-dispatch lifecycle interruption as unknown. The React [event handler guide](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/learn/responding-to-events.md) illustrates triggering work from explicit user interactions. The 12-language demo has no real login, links or server mutation; synthetic browser tests block external traffic. It is not an informed-consent design review, a production E2E test, or account-scoped recovery. Any real implementation still needs server-enforced authorization, privacy and age/guardianship review, durable uncertainty handling, and deployment work.

### Volatile fencing after uncertain invitation acceptance

The unwired core helper now keeps an in-memory unknown-outcome marker scoped to the captured user and progress epoch. It refuses another preview for that scope until an explicit `reconcile(true)` invokes the draft `game9k_fence_family_invites` RPC successfully under a freshly verified matching context. This RPC is a write: it rotates that user's invitation version and can supersede other outstanding invitation actions. A successful fence says only that older versioned actions have been fenced; it does not identify a counterpart, establish whether acceptance happened, or replace a fresh authorized link read. Failed, malformed, interrupted or overlapping fence attempts retain the marker. PostgreSQL's [MVCC source documentation](https://github.com/postgres/postgres/blob/39d17107d472e98f82907e54eae7a007595077e1/doc/src/sgml/mvcc.sgml) describes the lock/wait and predicate recheck on which the draft's version fencing relies. An isolated PGlite test exercises a lost reply after a committed acceptance; other tests use mocked transport.

The marker exists only for this helper instance: reloads, disposal, another tab/device, legacy or noncooperating callers, and storage loss defeat this local guard. The browser adapter and fictional demo now expose the fence flow; the demo uses only an in-memory mock. An eventual real host must explain the fence's side effects, verify the account, provide explicit recovery and authorized link refresh, and address durable, multi-device uncertainty before use. The SQL remains a draft; no production service was changed.

### Lifecycle-aware invitation recovery adapter

The experimental browser adapter now exposes a current-account unknown marker and an explicit recovery fence, only while the browser reports the page eligible. The core additionally checks the adapter's eligibility predicate before dispatch and before accepting results. This avoids clearing the local marker or claiming confirmation when visibility silently becomes hidden during a response, even if no lifecycle event arrived. The user must request recovery; the adapter does not automatically re-fetch or fence on focus. [TanStack Query's focus revalidation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/window-focus-refetching.md) illustrates lifecycle-triggered freshness handling; this mutation deliberately avoids automatic revalidation because the fence rotates invitation state. The fence still cannot prove acceptance or identify a link, and the volatile marker is not durable or cross-device. Events/visibility may be missing or late, background operations can commit despite abort, and the browser clock or network status is not an authorization source. Tests use synthetic lifecycle changes and mocked RPC; the feature and SQL are not production-wired.

### Fictional invitation recovery demo

The development-only invitation demo exposes an explicit sample recovery action after a mock acceptance has an unknown outcome for the current fictional account. It explains that fencing can supersede other pending invitation actions and cannot prove whether a link exists; the user must check a separate acknowledgement before triggering it. A successful sample fence says the link outcome remains unknown, not that a family was linked. The browser adapter now notifies subscribers after lifecycle transitions so a restored page can show its scoped marker, while preventing actions re-entered during those notifications. [TanStack Query's mutation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/mutations.md) describes coordinating mutation scopes; this prototype drops overlaps locally rather than queuing or retrying them. The demo mock has no backend and does not reproduce durable or cross-device recovery. Optional local Chromium tests block external traffic and use synthetic lifecycle events; this is not a production consent, safety or end-to-end validation.

### Studio submission URL feedback

Studio now checks both game and image URLs locally before inserting, using the same HTTPS/no-whitespace/no-credentials parser as catalog generation plus the existing database's literal `https://` prefix. An invalid URL produces a translated message that the submission was not sent, preserves the draft, and does not dispatch an insert; correcting it still requires a deliberate submit. The server-side PR validator retains the same rules through the shared helper, while the database constraints are unchanged. The [WHATWG URL parser source](https://github.com/whatwg/url/blob/a08ef586d5425254f5555838ab91ef80445b5843/url.bs) notes that parser validation errors do not necessarily terminate parsing, so a successful `new URL()` alone is not sufficient for these policy checks. This is user-facing input validation, not authorization, content-safety scanning or a guarantee of reachability; direct database clients remain subject to the existing database constraint and server PR validation, not this browser check. The browser test uses intercepted fictional Supabase traffic, not production submissions.

### Studio validation focus and blank text

Before sending, Studio also rejects studio names, game titles and descriptions consisting only of whitespace, retains the draft and identifies the first invalid field. URL and text validation now focus the field after the error is rendered, mark it `aria-invalid` and associate it with the translated message; the description retains its character-count hint as well. This is inspired by the [GOV.UK error-summary source](https://github.com/alphagov/govuk-frontend/blob/619e1675e6fa63702798c5a3c87aae0fbe39ce68/packages/govuk-frontend/src/govuk/components/error-summary/error-summary.mjs), which focuses a relevant target to give users context. The browser prevents this insert without contacting Supabase; direct API clients remain governed by the existing database and server validators. It is not a content or rights review. Chromium tests use fictional intercepted traffic; screen-reader behavior and production submission were not tested.

### Safe rendering of stored Studio and Admin links

Studio and Admin now render a game or image link only if the stored address passes the same client HTTPS/prefix/no-credentials check as new Studio input. Malformed values produce a localized unavailable label without printing their raw contents. Admin PR links must match the exact canonical repository and positive pull number; invalid PR addresses are not clickable and PR management buttons are disabled for that card. Existing submission status remains visible for manual inspection, and the server's independent checks remain in force. This follows [OWASP's XSS prevention guidance](https://github.com/OWASP/CheatSheetSeries/blob/560f4909c65fd272ee04b6c4e4b4c0c94e87f108/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.md) that framework protections do not replace application-specific URL validation. An allowed HTTPS link is not proof of a safe destination, ownership, correct content or a genuine PR response; links may redirect. No database data or production service was changed. Browser tests use fictional intercepted Supabase responses.

### Bind reviewed PR heads to the current card

The Admin client now binds each reviewed head SHA to its exact canonical PR URL and open state. On each successful list refresh, it retains the head only if the same unique submission still points to that open PR; missing, duplicate, changed or closed cards discard it, including if the URL later reverts. Failed admin access or list loading clears the cached heads. PR actions are disabled during list loading, and a generation check prevents an older operation response from restoring a head after a refresh. This is a local UI safeguard inspired by [GitHub CLI's expected-head merge implementation](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/merge/merge.go): the server's authenticated GitHub expected-SHA check remains authoritative. A matching URL and SHA do not prove an admin actually reviewed content, and the PR can change after a refresh. Local browser tests use fictional Supabase and GitHub responses; no production PR was changed.

### Require the selected PR identity on Admin requests

GitHub CLI's [merge request implementation](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/pkg/cmd/pr/merge/http.go) sends both a pull request ID and an expected head OID; a SHA alone is not a PR identity. Similarly, Admin now sends the selected canonical PR URL for sync, close and merge. The API checks it against the authenticated database read before preflight or GitHub work; missing, malformed or stale URLs fail closed. This prevents a stale card from directing an operation to a different stored PR, even if both have the same SHA. GitHub's own PR checks and expected-SHA merge still apply. This is a point-in-time database check, not an atomic database/GitHub transaction, a proof of review, or protection against a later change of the database mapping. Older open clients need a reload after the API deploys. Route and browser tests use fictional services.

### Reject ambiguous GitHub PR states

The GitHub CLI [PR model](https://github.com/cli/cli/blob/2006248664a76fafebb5a2914f81fcd4013b0200/api/queries_pr.go) represents state and merge time separately. Admin PR management now validates both on each GitHub read: an explicit null merge time is required for an unmerged PR, and a merged PR must be closed with a valid UTC merge timestamp. Missing, malformed or contradictory fields abort rather than turning an unknown result into an open, closed or merged status. This applies both before a mutation and on the read afterward. If GitHub already accepted a mutation before an invalid or failed follow-up read, the operation is uncertain and needs inspection/reconciliation; no distributed transaction or proof of publication is implied. Tests simulate GitHub responses rather than mutating a real PR.

### Compare deployment identity as well as commit

[Vercel's environment source](https://github.com/vercel/vercel/blob/e78cb7c5ee1f780cfcc8cf0e106df59260bc6549/packages/functions/src/get-env.ts) describes `VERCEL_DEPLOYMENT_ID` as a unique deployment identifier. The publication verifier now requires the build-frozen manifest's deployment ID on both reads and rejects a changed ID even when the Git SHA and game still match. A missing/malformed ID or inconsistent second read is unavailable, not a negative observation. Builds that do not expose a valid `VERCEL_DEPLOYMENT_ID` will fail closed until their provenance configuration is corrected. This self-reported ID is not independent Vercel attestation, cannot detect away-and-back transitions, and does not by itself prove promotion or readiness. Tests use fictional manifests and Edge transport, without production writes.

### Dismiss a fictional invitation preview

The dev-only invitation demo now provides an explicit dismiss action in all twelve languages, alongside confirmation. It invalidates the in-memory preview, clears the local consent checkbox and returns keyboard focus to the preview button. It sends no acceptance, rejection or revocation request: the same invitation may be previewed again and still requires fresh consent. This is a fictional UX, not a production family link. The event-handler approach follows [React's interaction guidance](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/learn/responding-to-events.md); browser coverage runs against the in-memory demo and does not establish real-world consent or identity.

### Preview either invitation direction in the fictional demo

The development-only in-memory demo can now select whether the sample invitation was created by a parent or a player, with native grouped radio inputs and twelve manually translated labels. The displayed role comes from the preview snapshot; changing the sample role invalidates that snapshot and clears its confirmation. Controls are disabled during in-flight or uncertain operations. The group follows the [W3C ARIA Practices radio pattern](https://github.com/w3c/aria-practices/blob/457f47a33e274b84c9965cd79615975d4282438a/content/patterns/radio/radio-group-pattern.html); native controls provide their usual keyboard behavior. A browser test exercises both fictional directions. An isolated PGlite test also checks a player-created draft invite requires parent confirmation, records the expected roles and is single-use. These do not verify real-world family relationships or deploy the draft SQL, and no production invitation was sent.

### Remove a fictional family suggestion

The isolated catalog demo now lets a user preview and explicitly remove a sample suggestion from the in-memory list. It does not block the game or delete a real recommendation. The action captures the sample review revision; a changed revision or missing selection cannot apply a stale removal. Cancel retains the suggestion, and focus returns to the opener or the list heading when the opener disappears. Labels are manually supplied for twelve languages. Native buttons and descriptive accessible names follow the [W3C button pattern](https://github.com/w3c/aria-practices/blob/457f47a33e274b84c9965cd79615975d4282438a/content/patterns/button/button-pattern.html). Browser coverage intercepts external requests; the existing parent-scoped SQL/adapter remains experimental and is not connected to this UI or deployed.

### Bound JSON in the publication and reconciliation Edge functions

The draft Edge functions now stream and cap incoming and upstream JSON at 64 KiB, validate the declared JSON media type, UTF-8 and JSON syntax, and treat invalid, redirected or oversized bodies as unavailable rather than a negative result. The byte limit is checked independently of Content-Length, and rejected streams are cancelled where possible. This follows the bounded buffering idea in [get-stream's source](https://github.com/sindresorhus/get-stream/blob/1381aa54a5211cdbae1a373f4877e9bc229efdbd/source/contents.js). Cancellation does not roll back a dispatched database write; an invalid response after a write is uncertain. The cap also does not bound a stalled stream's duration if its transport ignores abort. Local tests use mocked transports; these changes require deploying both Edge functions together with the shared helper and have not been deployed to Supabase.

### Bound small Studio and Admin API requests

The four Next.js PR-creation, PR-management, publication and reconciliation endpoints now read JSON request bodies with a 16 KiB byte limit, independently of the supplied Content-Length, before contacting Supabase or GitHub. The reader requires JSON media type and valid UTF-8/JSON; malformed or oversized requests receive a generic 400. A normal 1,000-character multilingual approval note remains within the limit. This is inspired by [Express body-parser's JSON input handling](https://github.com/expressjs/body-parser/blob/e5289904a04278420c20651da2c2bd9fb5135ec7/lib/types/json.js), not a replacement for authentication, field validation, rate limits, or platform connection controls. Tests run the route handlers with injected fictional services and do not make live changes.

### Distinguish reconciliation from refreshing the Studio list

After the reconciliation Edge call succeeds, the Studio client now checks that its subsequent Supabase submission-list read returned exactly one matching item with the returned status before showing the in-card success message. A failed, missing, duplicate or conflicting refresh instead displays a translated list-level warning and a retry control, including when the item no longer appears. The warning does not claim the Edge operation failed; it only says the refreshed list could not confirm its result. Session and load-generation fences still discard outdated replies. This follows the distinction between mutation completion and awaited related-query invalidation in [TanStack Query's guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/invalidations-from-mutations.md). Tests use mocked Supabase and Edge responses; neither the list read nor the status comparison is independent deployment attestation.

### Keep reconciliation warnings through unsuccessful retries

An incomplete Studio reconciliation refresh is now tracked per item in memory. A failed, missing, duplicated or conflicting retry does not remove the warning; a later unique matching list row clears only that item's warning. A newer successful reconciliation can supersede an older warning for that item, and account changes clear the local warning state. This follows the separation of cached data and revalidation errors in [SWR's implementation](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts). A warning is an ephemeral UI hint, not a persistent audit, authorization mechanism or proof of publication. Browser tests use mocked transport and exercise repeated failed and stale retries.

### Require an explicit host launch signal for the experimental coordinator

The unwired play-start coordinator now skips participation bookkeeping unless `launch()` returns the literal boolean `true` synchronously. Failed, missing, non-boolean or asynchronous launch results cause no subscription, hashing or send; the original return value is still passed to the caller, who is responsible for any promise rejection. This is a deliberately conservative host contract, not evidence that an iframe loaded, that a person played, or that a game was completed. A late cancellation still cannot undo a server write already committed. [TanStack Query's cancellation guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md) illustrates cooperative cancellation; the existing draft RPC still enforces its own identity, opt-in, catalog and daily-limit checks. Unit and isolated PGlite tests exercise the contract without a production game launch or database deployment.

### Validate exact game identity before experimental point tracking

The experimental game-key builder now rejects non-literal HTTPS prefixes, whitespace, ASCII control characters and backslashes rather than hashing a raw string that a URL parser may silently reinterpret. The [WHATWG URL source](https://github.com/whatwg/url/blob/a08ef586d5425254f5555838ab91ef80445b5843/url.bs) explicitly removes ASCII tabs and newlines while parsing. The builder also requires a 32-byte ArrayBuffer from SHA-256 before creating a key. Valid game URLs remain hashed exactly as supplied, including query differences; checks do not establish content safety or verified play. The current 468 catalog entries pass and retain their previous keys. The local label-producer hash pin was deliberately updated for this source change: pinned source checks must match the new build commit and do not prove production deployment. Tests use local/fake crypto and no live writes; family points are still unwired.

### Separate age self-declaration from progress consent

The unwired consent adapter no longer infers `p_confirm_13_plus` from a generic enable confirmation. Enabling now requires both `confirmed: true` and a separately supplied `ageConfirmed: true`; missing, false or non-boolean values fail before pausing context or calling the RPC. Disabling remains available without an age declaration. This is a change to an experimental interface, so a future host must explicitly capture both choices and invalidate them on account/context changes. The draft SQL independently requires the age boolean, but neither boolean verifies age, guardianship, informed consent, or legal compliance. [Keycloak's required-action source](https://github.com/keycloak/keycloak/blob/e9a0a9e9ead84a2f5aa2f40e8d770e5e228b27b1/services/src/main/java/org/keycloak/authentication/requiredactions/TermsAndConditions.java) illustrates treating a declined action separately from an accepted one; no code was copied. Unit and isolated SQL tests use fictional users; the family draft remains undeployed.

### Model age and consent separately in the family demo

The local sample reducer now requires both a simulated enable confirmation and the separate 13+ self-declaration before restarting sample progress, matching the unwired consent adapter's contract. The checkbox is cleared on a simulated role switch and the confirm button remains disabled until checked again; enabling restarts the sample at zero with no link. [React's reducer guidance](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/learn/extracting-state-logic-into-a-reducer.md) informed keeping these checks together in the reducer. Chromium tests exercise Vietnamese, English and Arabic on a phone-sized viewport with fictional data, and existing copy covers twelve languages. This does not verify age, informed consent or guardianship; the demo starts with invented sample progress and is not a real account feature or production deployment.

### Abort local waits for activity-sharing changes

The unwired player-scoped sharing adapter now uses the shared abortable-wait helper for both changing sharing and fencing an uncertain result. If the caller aborts while a non-cooperative transport remains pending, the local result becomes `unknown`; it does not claim that sharing was paused or resumed, and a later explicit fence can observe current state. Invalid signals fail before dispatch. This extends the existing version and account checks, not a deadline or rollback guarantee: a server write may already have committed and previously disclosed data cannot be recalled. [Supabase's PostgREST builder](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts) passes an AbortSignal to the request, while [TanStack Query's cancellation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md) describes cooperative signal use. Mocked transport and isolated SQL tests do not establish live delivery, cross-device revocation or production privacy behavior; the draft remains undeployed.

### Bound local waits for family unlink operations

The experimental unlink adapter now stops waiting locally when the caller aborts preparation, unlink or a reconciliation fence, even if the transport ignores the signal. A dispatched unlink or fence remains `unknown` until a later explicit fence observes state; preparation raises unavailable and never returns a late challenge. Preparation itself writes a challenge, so an aborted or delayed request may still rotate it and invalidate an earlier confirmation. Isolated PGlite coverage exercises that ordering and verifies the older challenge cannot unlink after rotation. [Supabase PostgREST's abortSignal implementation](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts) motivated passing the signal through as well as bounding the local wait. Abort does not cancel a committed write, automatically fence, guarantee privacy or impose a deadline without a caller signal. These are prototype adapters and draft SQL, not live family operations.

### Invitation expiration validation

The unwired invitation preview accepts only a timezone-qualified timestamp with seconds, a real Gregorian calendar date and up to six fractional digits. Malformed or ambiguous expiry values fail closed rather than relying on JavaScript's permissive `Date.parse` normalization; a malformed response cannot be displayed or confirmed. The approach was informed by [validator.js's ISO-8601 strict calendar-date check](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isISO8601.js), while intentionally accepting a narrower PostgREST-style timestamp subset. Local clocks and this validation do not establish authorization: the server must still check expiration when accepting. This is draft functionality, not a live family invitation deployment.

### Participation context snapshots

The experimental play-start coordinator captures each context field once and validates the captured values before use, including requiring primitive UUID strings. Context changes still cancel tracking, while malformed context does not prevent game launch. This follows the general distinction in [React's external-store snapshot guidance](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useSyncExternalStore.md) between a snapshot and a changing underlying store. The host must still supply verified context, synchronously notify invalidations and advance revisions; this local check does not authenticate a player or prove gameplay, and the server must enforce identity and epoch independently. This coordinator remains unwired.

### Family read context snapshots

The experimental activity reader and invitation preview view now each capture the enabled flag, account, epoch and revision once per snapshot and validate exactly those values before using them. Tests cover changing getters, invalid account values and suppressed reads or display. The approach is informed by [TanStack Query's guidance](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-keys.md) that every changing variable identifying fetched data belongs in its identity. This is not an atomic read of a malicious or nonconforming store: the host must still supply verified, coherent context, advance revisions and synchronously notify invalidations; SQL authorization and caller rechecks remain necessary. The adapters remain unwired and do not guarantee cross-device revocation.

### Bounded Next.js request-body waits

The four Studio/Admin Next.js JSON readers also stop locally after 10 seconds or when the request signal aborts, cancel the body stream and return a generic invalid-request response before any Supabase or GitHub call. This is a total body-read bound rather than the per-chunk idle timeout described in [Undici's client options](https://github.com/nodejs/undici/blob/abf04ed5faa7112697ca79e6fe88f0b40a9d99bb/docs/docs/api/Client.md). Mock-stream tests cover stalls and aborts; actual disconnect propagation depends on the runtime. The timer does not cover headers, upstream platform buffering, event-loop starvation, downstream calls, rate limits or any write already dispatched. The Edge functions have separate readers and are not changed.

### Parent activity access boundary (draft only)

Raw play-start rows contain a precise creation timestamp and are now restricted
by RLS to the owner. A linked parent must use `game9k_read_family_activity`,
which checks the link, sharing state, expected account and epoch, and returns
at most eight recent game/date pairs without timestamps. This closes a bypass of
that bounded view, not a general security audit: owners can still read their own
raw rows and a parent who also records their own starts can read those. SQL
snapshot isolation also cannot retract a read already in flight when sharing is
paused. See PostgREST's explanation of database authorization and RLS:
https://github.com/PostgREST/postgrest/blob/62ad97665eac8f306826a6474774dc0b2402b2a2/docs/explanations/db_authz.rst.
The draft remains undeployed; all release gates above still apply.

### Invitation issuance quota (draft only)

In addition to five outstanding codes, the draft now permits at most ten
successful invitation issuances per account in a fixed one-hour window starting
at the first issuance. Cancellation, use, and opt-out/re-enable do not reset the
quota. The private consent marker holds a count and window start until account
deletion, a new issuance resets it, or a trusted cleanup clears an expired window. This is
personal data requiring disclosure and retention review. Marker and profile
locks are acquired in the same order as opt-out; a rolled-back transaction does
not consume quota. A fixed window permits bursts on either side of a boundary.

This is not a general rate limiter: failed requests, preview/accept, account
creation, distributed accounts and network-level abuse remain unbounded. Other
release gates and independent concurrency/security review still apply. Supabase
Auth's [burst limiter](https://github.com/supabase/auth/blob/825170ff1a020491467a94d1d7d22f62080b3f6d/internal/ratelimit/burst.go)
uses a token bucket; this simpler database window intentionally behaves
differently and is limited to successful issuance. The limits are provisional,
not product or legal policy. Tests run against isolated PGlite, not production.

### Expired invitation quota metadata cleanup (draft only)

The draft supplies a service-only batch RPC that clears the quota count and
window start after expiry, without deleting or rotating the consent marker.
The batch locks the same marker as issuance, skips locked rows and caps each
call at 1,000; an index supports locating eligible markers. A server-only
experimental retention pass and aggregate backlog reader now cover this fourth
kind of cleanup. The count is a point-in-time observation, not a guarantee that
all work is complete; zero from a batch may mean rows are locked. A timeout can
mean a transaction committed, so no automatic retry or completion claim is made.

This draws on PostgreSQL's [locking clause documentation](https://github.com/postgres/postgres/blob/7b26e7981ae4ee99c42bd1ac6dec42c53a039e5c/doc/src/sgml/ref/select.sgml),
which warns that SKIP LOCKED gives an inconsistent view. Isolated PGlite tests
and a temporary real PostgreSQL multi-session test exercise rollback, permissions,
active-window preservation and skipped locks; neither is a production audit.
No scheduler or alerting has been installed. Metadata may persist past expiry
until a cleanup runs or another issuance resets it. Privacy review, monitored
scheduling, concurrency review and other release gates remain mandatory.

### Retention job coordinator (not scheduled)

`lib/family-retention-job.js` composes bounded batches for history, expired
invitations, expired unlink challenges, and expired invitation quota metadata
in that order, then reads a capped aggregate backlog. The caller must supply a
trusted service client, configuration and cancellation signal. Unknown or
stopped writes halt the remaining pass without retry; previously confirmed
counts remain lower bounds. A batch limit or a zero count does not prove that
all eligible data was removed, and the final read is a point-in-time observation
that can become stale. An error after dispatch may still have committed.

[Vercel's cron example](https://github.com/vercel/examples/blob/687afb4fba21d554e5fd93fac549555722d3d56f/solutions/cron/pages/api/cron/%5Bcron%5D.ts)
illustrates the separation of scheduler invocation from update work. This module
is deliberately **not** an HTTP endpoint or scheduler; the example does not
provide the authentication, secret isolation, overlap prevention, alerting,
monitoring, retention-policy approval or recovery required here. Aggregate
results are sensitive operational data and must not be returned to browsers or
public logs. Overlapping jobs are not coordinated; row locks and batch caps do
not replace a distributed scheduler lock. No credentials, real data, or live
provider were used in tests. Production rollout remains blocked on the release
gates above and a reviewed secure scheduler.

### Read-only account status against an isolated test project

`/family-account-staging` is an unlinked development-only diagnostic, not the
public family feature. It uses the existing user-scoped Supabase client and
`auth.getUser()` to verify the signed-in identity, then reads only that user's
`user_id` from the draft opt-in profile under RLS. An auth event immediately
invalidates the display; a newer refresh or unmount suppresses older results.
Focus or an explicit button rechecks. It has no create, enable, invite, link or
activity action; a profile does not prove age, guardianship, a relationship,
verified play or completion. Status is a point-in-time read and events or focus
may not be delivered immediately on every device.

The server route requires `NODE_ENV=development`, a non-production Vercel
context, `FAMILY_PROGRESS_STAGING=1`, and an exact match between
`FAMILY_PROGRESS_STAGING_URL` and `NEXT_PUBLIC_SUPABASE_URL` for an HTTPS
Supabase project distinct from the known production project. This configuration
check cannot prove that a project is isolated or contains only test accounts;
the operator must ensure both, install the draft only in a disposable test
project, and use fictional accounts, never real children's data. Nothing is
created or migrated by this page, and no staging deployment was performed.
The [Supabase account example](https://github.com/supabase/supabase/blob/0b3fa1e9d511c814c6a4b5f6e27f9ef25092eeff/examples/user-management/nextjs-user-management/app/account/page.tsx)
separates authenticated account identity from its form; this diagnostic uses
verified `getUser()` rather than trusting auth event payloads. Mocked client and
isolated PGlite tests are not live authentication or a security review. All
family production release gates remain in force.

### Isolated staging consent screen (not production)

`/family-consent-staging/` is a separate, unlinked development-only screen for
explicit opt-in and opt-out against the draft SQL. It requires all of the
read-only staging gate conditions plus `FAMILY_PROGRESS_STAGING_WRITES=1`;
it rejects the known production project and does not create a project or
apply a migration. The operator must ensure the selected project is isolated
and contains only fictional test accounts; the configuration gate cannot prove
that. A real operator enabling this screen can mutate and delete data in the
selected project. It is not suitable for live accounts or actual children.

Preparing verifies the user with `getUser`, fences older consent decisions, and
shows the verified account email and observed on/off state. Preparation itself
rotates a consent version and can invalidate other pending decisions. Enabling
requires a separately checked 13+ declaration, a nickname and confirmation;
disabling requires confirmation and warns about deletion. An auth event clears
the decision and cancels the local wait. A timed-out/interrupted write is
reported as unknown, never automatically retried; re-preparing fences stale
versions and observes a point-in-time state, but an earlier delayed fence may
still invalidate a later decision. Deleting a profile cannot retract data
already read, and consent/age/guardian/legal and security reviews remain open.
The staging screen does not wire game tracking, invites or family links. Its
local no-op tracking pause is valid only because this screen has no tracking;
a production host must use a shared consent-aware tracking context.

The implementation is informed by [Supabase's account form](https://github.com/supabase/supabase/blob/0b3fa1e9d511c814c6a4b5f6e27f9ef25092eeff/examples/user-management/nextjs-user-management/app/account/account-form.tsx),
which separates authenticated identity and explicit profile updates. Our
confirmation, fence and unknown-outcome handling are separate. Tests use
fictional intercepted auth/RPC responses and isolated PGlite SQL; no live
Supabase authentication or Google login was tested. Supabase Branching was
unavailable on the current plan and no upgrade or alternate project was created.
All production release gates remain in force.
