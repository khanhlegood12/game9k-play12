# Personal notifications: isolated database draft

`supabase/drafts/account_notifications.sql` is an experiment, not a migration,
not deployed and not connected to the account page. The page correctly says
notifications are unavailable. The pinned `game9k-play` source tree at
`b1b0a2b6b528a8920b42f03840d63a0bc52032f8` had no notification-specific component
found by filename; its Studio history is a separate feature, not an inbox. Do
not infer a notification implementation from it.

The draft gives authenticated recipients read access to their own selected
columns via RLS and no client insert, update or delete permissions. One
security-definer function marks an owned ID read, preserving the first read time;
missing and unowned IDs both return false. Deleting an auth user cascades the
associated notification rows. In-memory tests cover role/recipient isolation,
forgery attempts, cross-user marking and deletion. These are not production E2E.

Before release, design and review the trusted event producers, authorization and
sanitization of content, deduplication, retention and deletion, abuse limits,
read consistency and pagination, privacy and audit requirements. Limit what
producers place in messages; read/unread is not proof of delivery or viewing.
Account deletion does not guarantee physical erasure from WAL or backups. Review
all grants and service-role behavior, reconcile migration history and test with
real roles in an approved environment. Do not apply this draft or imply working
notifications until those gates and UI integration are complete. No Supabase
upgrade or paid staging branch is assumed.

An experimental invoker-rights list RPC returns up to eight items, ordered by
`created_at, id` descending, with a paired keyset cursor and an unread filter.
It relies on the caller's column grants and RLS, not a supplied owner ID. Cursor
pagination avoids offset shifts but is not a snapshot: new rows before the
cursor and changes to read state may require a refresh, and a full page does not
prove a next page exists. Reset the cursor when changing the filter. This RPC's
page bound is not an anti-exfiltration or rate limit: authenticated recipients
also have direct SELECT on their allowed columns. Validate behavior under real
PostgREST, concurrent changes and equal timestamps before any rollout.

The [reference Studio directory migration](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261212000000_studio_directory.sql)
informed restricting public columns and paging considerations; its Studio
schema and offset paging are different and are not a notification inbox.

The draft now also has an experimental service-role-only producer using a
recipient/event UUID unique key. Exact retries return the original ID; changed
content with the same key fails instead of overwriting. Different recipients can
receive the same event key. This is not an event source: no existing moderation
or publication operation calls it, and no frontend can claim a notification was
sent. The trusted caller must authorize recipients, choose stable event IDs and
minimize content. Service credentials must never reach browsers. Deleting a
notification removes its event key so a delayed retry may recreate it; retention,
tombstones and concurrent deletion policy remain unresolved. Disposable PostgreSQL tests cover same-key concurrent identical and conflicting
requests and a rollback followed by a waiting request. They do not establish
safety of real service-role access, concurrent deletion or every isolation level.

For a future client, preserve the exact timestamp string returned by PostgREST
when reusing a keyset cursor. JavaScript `Date` rounds to milliseconds and can
skip rows with different PostgreSQL microseconds. A disposable PostgreSQL test
uses JSON timestamp strings and equal-timestamp IDs to check ordering; a real
PostgREST integration and client-side handling are still untested.

A disposable PostgreSQL test also exercises two concurrent mark-read calls on
one row, verifies the first read timestamp is retained, and checks a different
JWT subject cannot mark that row. This does not test every account-deletion or
transaction-isolation race, or actual Supabase JWT/role behavior.

`lib/account-notification-page.js` is an isolated future-client validator, not
wired to the UI. It rejects oversized or malformed pages, duplicate UUIDs and
read rows in an unread-only response, and preserves raw cursor timestamps. This
cannot establish row ownership (the RPC does not return recipient IDs),
completeness or a consistent snapshot; RLS remains the privacy boundary. The
validator's timestamp syntax is a compatibility assumption that must be checked
against actual PostgREST output before integration.

The prototype page validator also rejects impossible calendar dates (including
non-leap-year February 29) rather than accepting JavaScript's normalized dates.
It retains the original timestamp string and remains unconnected to the UI.

The isolated `lib/account-notification-reader.js` prototype clears old rows
before reads, ignores responses after account/filter changes or disposal, and
uses a local timeout. Tests use injected fake fetches; the helper does not
subscribe to auth events or bind a Supabase client. A future integration must
connect session changes, protect writes separately and verify RLS independently.
The [reference Studio history](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-history.js)
informed its generation/cancellation pattern, not its data model.

The draft RPC adapter `lib/account-notification-rpc.js` passes the unread filter,
exact timestamp/ID cursor, page size eight, expected user ID and abort signal to
the experimental RPC. The draft compares the expected ID with `auth.uid()` to
detect an account switch; the ID is not an authorization credential. The session
token and server RLS must protect access. The adapter and reader are not
connected to the application, and no real Supabase or PostgREST request was made.

The unconnected navigation prototype uses eight-item validated pages and opaque
read tickets; filter changes, back navigation and newer reads invalidate prior
tickets. It stores cursor history locally and caps traversal at 1,000 pages;
this is a UI guard, not a server quota. A full page only suggests another page,
which may be empty. It does not establish snapshot consistency. The source
[Studio pagination helper](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/lib/studio-pagination.js)
informed the eight-item convention; the draft uses keyset cursors rather than
fetching and slicing all rows.

The page validator also checks the draft SQL's descending `(created_at, id)`
ordering and exclusive cursor boundary, comparing timestamps at microsecond
precision across offsets. A malformed or out-of-order page is unavailable, not
an empty inbox. This detects some bad responses but cannot detect omitted rows
or turn paginated reads into a snapshot.

An integration test connects the adapter, reader and navigation to the draft
SQL in disposable PGlite through a PostgREST-shaped stub. It checks recipient
isolation, unread filtering, cursor precision and two-page traversal. This is
not a real PostgREST, network, authentication or production end-to-end test.

Validated rows are projected to the five expected RPC fields and copied before
being handed to the caller. This avoids propagating accidental extra response
fields or later mutations; it cannot protect data already sent by the server.
Validation snapshots each expected row and cursor field before checking it;
throwing accessors fail closed. This is defense in depth for the local helper,
not a substitute for server-side privacy or authorization.

The unconnected mark-read adapter calls the draft RPC with the notification ID
and expected user ID. The draft verifies this ID against `auth.uid()` before
writing, so it is a session-change fence, not an authorization credential. It accepts exact boolean responses and treats failures, aborts, malformed
responses and timeouts as unknown: the server may already have committed.
`false` does not distinguish a missing record from another recipient's record.
A future caller must use a session-bound client, suppress stale-session results,
refresh actual server state; the adapter bounds its local wait, with no automatic
retry. No UI is wired yet.

The disposable integration test also drives the mark-read adapter against the
SQL draft: it checks cross-recipient denial, the indistinguishable missing case,
repeated marking preserving the first timestamp, and an unread-list refresh.
The database stub is not a real PostgREST or production-session test.

The expected-user fence follows the pattern in the [Family dismissal adapter](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/lib/family-dismiss-actions.js). It cannot distinguish two sessions of the same user or cancel a write already committed.

The reader also copies and freezes the requested cursor before awaiting the
response, so later caller mutations cannot change the boundary being checked.
This is a local consistency guard, not an authorization boundary.

A disposable integration case simulates the database committing a mark-read
before its response is lost: the adapter returns unknown, does not retry, and a
subsequent unread-list refresh reflects the committed state. This simulation
is not a guarantee that every failed request committed or that a refresh races
safely with an in-flight write; a delayed transaction may commit after a refresh.

A disposable two-connection PostgreSQL test demonstrates the complementary
race under READ COMMITTED: an unread refresh can finish before a pending
mark-read commits, then a later refresh sees it as read. Therefore an observed
refresh is not a fence for a timed-out write. Any future UI must communicate
uncertainty rather than claiming the earlier refresh is final.
An invalid new read request also clears the current state and cancels an
in-flight read before reporting a generic error; it cannot leave a previous
account's data visible. The caller still must wire real auth events to `clear`.

`lib/account-notification-inbox.js` is an unconnected composition prototype:
it resets navigation on every reported session change (even the same user),
cancels old reads, resets cursors on filter changes, and keeps navigation data
separate from UI-owned row objects. Navigation booleans only indicate that a
request was accepted, not that it succeeded; consumers must use state events.
`canNext` is only a hint based on a full page, not proof of another result.
The caller must report every auth change, and server RLS remains mandatory.

The composed inbox is also exercised against disposable PGlite through the RPC
stub, including wrong expected identity, paging, filter reset and logout. This
still does not test real Supabase auth events, PostgREST or a browser inbox.
The composition tests also cover a failed next-page request followed by an
explicit retry or back navigation, and overlapping loads across a same-account
session refresh. An error is not treated as an empty inbox. These are simulated
reads, not proof of production session handling.

An unconnected mark controller prevents overlapping local writes, forwards the
expected user to the adapter, and suppresses late results after a session change
(including same-user refresh). It emits `unknown` for ambiguous outcomes; a
boolean return means only that an action was accepted. It never retries or
optimistically changes the inbox. The caller must wire every auth change, use a
bounded adapter and refresh when appropriate; a refresh is not a write fence.
A disposable integration case also holds an old user's write until after a
local account switch: the SQL write can still commit for the original user,
while the controller suppresses its late result and the new user's inbox remains
separate. This models an already-dispatched server operation, not actual network
or Supabase session handling.

A disposable deletion test confirms the unresolved retention risk: deleting an
individual notification removes its deduplication key, and a delayed producer
retry can create a new notification. Deleting the auth user cascades the row
and a later retry fails its foreign key in this draft. This does not resolve
backups, concurrent erasure, retry windows, or a future tombstone policy; those
remain release decisions, not production behavior.

## Separate tombstone experiment — not a retention decision

`supabase/drafts/account_notification_tombstones.sql` is a separate disposable-DB
experiment layered on the notification draft. It hides scrubbed rows from
recipients, clears message content and read time, retains the recipient/event
key, rejects all later replays, and cascades the retained key when the auth user
is deleted. A privileged scrub RPC is deliberately unavailable to clients.
PGlite tests cover those basic behaviors. Nothing applies this file remotely.

The retained IDs may themselves be personal data and persist without a configured
expiry in this experiment. No product or legal retention period, backup-erasure
policy, privileged caller authorization, purge/retry window, concurrent scrub
race behavior, audit or abuse controls are approved. Scrubbing a current row
does not erase prior WAL or backups. A separate privacy/security review and
real PostgreSQL concurrency and PostgREST testing are required before considering
this design, a migration, or any production deletion feature.

The first version exposed a race: under READ COMMITTED, an update-only scrub
could miss an uncommitted insert. The revised experiment inserts or updates a
tombstone using the producer's unique recipient/event key. Disposable PostgreSQL
tests exercise both creation-first and scrub-first interleavings and verify a
mark-read waiting on scrub does not restore the read timestamp. This does not
prove erasure across every isolation level, failed transactions, account deletion,
backup, producer or delayed event-ID reuse scenario.

Creating tombstones for unknown events introduces potentially unbounded storage
and permits a privileged caller to suppress future events. Authorization, abuse
limits, retention, purging, transaction failure and account-deletion races remain
unresolved. No expiration or production rollout is authorized by these tests.

Additional disposable PostgreSQL tests exercise two account-deletion/scrub
interleavings: when account deletion wins, a waiting scrub fails the FK; when
scrub wins, account deletion waits and then cascades the retained keys. These
are specific READ COMMITTED schedules, not proof of backup erasure, safety at
other isolation levels, account-ID reuse, or production auth behavior.

Disposable PostgreSQL tests also cover transaction rollback: if an in-flight
scrub rolls back, a waiting create can succeed; if the producer rolls back, a
waiting scrub can commit a tombstone. A canceled or uncertain scrub therefore
must never be presented as confirmed deletion. These outcomes do not establish
recovery or retry rules for a deployed service.

Disposable permission tests also check that scrubbed rows are hidden from direct
recipient SELECT, restricted metadata columns remain unavailable, client writes
and scrub calls are denied, and the same event ID for another recipient remains
visible and replayable. These checks do not audit production grants, roles,
service credentials or real PostgREST behavior.

In disposable tests, repeated scrubs and two concurrent scrubs of the same
recipient/event retain a single row and the first `deleted_at` timestamp. This
is an idempotency property of the experiment, not proof that an uncertain
transaction committed or permission to retry a production deletion.

Local coordinator tests also cover a synchronous session change from the UI's
loading/pending callback before the deferred transport starts. In that tested
schedule, the old request is not dispatched; this does not cancel a request
that has already reached the server or replace backend authorization.

### Paging under concurrent changes

A disposable PostgreSQL READ COMMITTED test holds a newer insert open while
reading the first page, then commits it: navigating forward from that cursor
misses the new row, while restarting at the head finds it. In a separate
schedule a late insert older than the cursor appears on the next page, and a
row marked read between page requests disappears from the unread result.
Keyset ordering avoids offset shifts, but **does not provide a snapshot** or
an exactly-once traversal of a changing inbox. A future UI must offer an
explicit refresh/restart and must not claim its current pages are complete or
that a refresh fences an in-flight write. These tests use fixed fictional data
and local PostgreSQL, not PostgREST or a deployed event producer.

The unconnected inbox coordinator now exposes `refresh()` to cancel the local
read and restart at page one without changing the unread filter. It suppresses
the restart if a synchronous UI callback changes session, disposes the inbox,
or starts a newer read. Its boolean only means the read was accepted, not that
it succeeded. As above, neither this helper nor abort can undo a server write.
There is no notification UI or production connection.

### Installed SDK and simulated transport

A local integration test now exercises the installed Supabase JS SDK's actual
RPC request serialization through the draft inbox and mark-read adapters. Its
intercepted fictional HTTP transport calls isolated PGlite SQL and checks
expected-user parameters, raw microsecond cursors, filtering, owner mismatch,
read marking and error handling. Additional intercepted tests exercise abort
on account change and a lost write response without automatic retry.

This stub does **not** implement PostgREST, validate JWTs, exercise CORS or make
real network calls; it cannot establish production authorization, session
binding, cancellation or PostgREST compatibility. No migrations were applied.
A simulated SDK write that ignores an abort also confirms the local controller
suppresses the old account's eventual result; the stub deliberately allows the
mock server operation to complete, so this is not evidence of cancellation.

A separate test now uses real loopback HTTP and the installed SDK with a
fictional bridge backed by isolated PGlite. It tests an account switch after an
old mark-read was dispatched: the bridge can still commit A's write while the
local controller suppresses its result and B's inbox remains separate. The
bridge maps fixed test tokens to database roles and is **not PostgREST or JWT
validation**; its intentionally controlled schedule cannot establish behavior
of real networks, Supabase sessions or concurrent bridge connections.


The draft list adapter and reader validate a detached cursor (UUID and strict
timestamp preserving microseconds) before starting a request. Already-aborted
signals and invalid adapter inputs are rejected without calling the SDK; getter
errors are reported generically. The installed SDK was exercised with fictional
intercepted transport, not a live Supabase/PostgREST endpoint. These checks are
input consistency measures, not authorization or a server snapshot guarantee.


The experimental reader and mark controller propagate exceptions thrown by
consumer state callbacks, releasing their local scopes rather than translating
those exceptions into transport errors. A callback can throw *after* a write
has committed: a rejected controller promise does not establish rollback or
make retry safe. A disposable PGlite/stub test exercises that schedule, not
real Supabase or a complete error-handling policy for a future interface.
