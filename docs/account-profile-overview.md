# Account overview: first local increment

The account page displays the current session's email and optional display name
from `user_metadata.full_name` or `user_metadata.name`. Metadata is unverified
and must never be used for authorization, identity, age, or guardian checks.
The overview is read-only; it does not create a public profile or store data.
Notifications are explicitly unavailable, not an empty inbox. No database,
storage, auth configuration, or Vercel project was modified for this increment.

The GitHub reference inspected was the pinned `game9k-play` component
`app/components/studio-profile.js` at commit
`b1b0a2b6b528a8920b42f03840d63a0bc52032f8`. It covers a separately moderated
studio profile, not personal profiles or notifications; its database model was
not copied. A real editable profile and notification inbox need separate design
and tests for ownership, RLS, retention, write uncertainty, and account changes
before any migration or deployment. The screenshots are UI references, not
evidence those backend capabilities exist here.

The display helper rejects excessive length and hidden control/directional
characters in session name and email instead of truncating or silently altering
them. It falls back to the next display name or the existing missing-value copy.
Ordinary multilingual text remains supported. This is display hygiene, not
verification of the account holder or the email address.

The summary also displays the current session's `created_at` when it is a valid
zoned timestamp, formatted in UTC and localized in the supported languages. A
missing or invalid timestamp uses the existing unavailable copy. It is a
read-only session field, not proof of identity, age, or account verification.

The UTC formatter reuses the existing Funding timestamp validation; its
[reference implementation](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/lib/funding-registration-date.js)
rejects impossible dates and unknown offsets instead of relying on JavaScript's
date normalization. Tests cover leap dates, offset conversion and all 12 UI
languages. Session values remain unverified display data.

For machine-readable `<time datetime>`, accepted PostgreSQL-style timestamps
are normalized to a standard `T` separator and full numeric offset without
rounding their fractional seconds. The human-readable label remains in UTC.

Values consisting only of invisible characters or combining marks use the same
missing-value fallback. Joiners and marks within meaningful names remain allowed
for multilingual text and emoji; this rule does not verify a displayed name.

The signed-in account banner uses the same display-only email validation and
localized missing-value fallback as the personal summary, including in Studio.
This does not alter the authenticated session or the stored email.

The session observer forwards same-account `USER_UPDATED` events, and discards
queued loads from earlier events. Local unit tests cover a late bootstrap read
and sign-out after an update; they do not establish delivery of real Supabase
Auth events or production behavior.

The UTC designator is isolated as left-to-right text inside the localized time,
so it is not reordered with adjacent right-to-left content. The timestamp and
localized date remain unchanged.

Sign-out uses the shared local action gate and a bounded wait. An error or
local timeout shows a localized unconfirmed-status message rather than claiming
success. The auth observer remains responsible for updating the displayed
session. A timeout does not cancel Supabase's sign-out, and the local
identity fence cannot undo a request that has already started or prove which
session the backend invalidated. Real network/session races remain untested.

If the initial session observer or bootstrap read reports an error, the local
UI shows an unknown-session message and a reload action instead of presenting
it as a signed-out state. A later observed auth event clears this message. This
is a display state, not proof of server authentication; the browser regression
suite uses mocked authentication and does not exercise a real bootstrap error.

Limitation: the installed Supabase Auth JS 2.120.0 can emit an
`INITIAL_SESSION` event with a null session after catching an internal error.
That event does not carry the error. The local observer now waits for the
separate bootstrap read when the initial event has no user, with a 20-second
local deadline. A newer sign-in or sign-out event wins; late bootstrap and
initial snapshots are ignored. If that read succeeds with null, the UI still
cannot tell whether the SDK previously swallowed an error; if both paths hide
the error, the unknown-session view cannot detect it. Waiting does not cancel
the SDK read or prove server authentication. Real SDK/network behavior and
recovery remain untested.

A local integration test uses the installed Auth SDK with fictional in-memory
storage and a stub transport: a real null initial event is followed by a
simulated failing bootstrap and a later simulated sign-in response. It does not
call Supabase. A storage adapter that throws during SDK initialization also
produced an unhandled rejection in a separate local experiment; that failure
mode is not handled or covered by this integration test.
A separate local SDK test waits until the initial null event, then forces the
real `getSession()` storage read to throw; the observer reports an error and
accepts a later sign-in event. Initialization-time storage failure remains a
different, unresolved case.

Bootstrap responses missing the `data.session` field, or carrying a malformed
non-null session without a user ID, are treated as unknown instead of signed
out. This is a response-shape check, not validation of the session's identity.
A newer auth event still supersedes a late malformed response.
Local SDK coverage also restores a fictional persisted session through the
real `getSession()` method while the initial event is deliberately delayed;
it checks that the late snapshot does not replace or duplicate that result.
The transport and identity in this test are fictional.

For malformed non-null auth-event sessions, the observer invalidates queued
loads, invokes the consumer's session-clearing callback, then reports an
unknown-session error without scheduling a signed-out load. The UI's existing
session-change handling clears account-specific state and fences local action
results. This is a local safety measure, not a server-side cancellation or
identity check; previously dispatched work may still complete remotely.
The mocked-auth Chromium regression also injects a malformed same-origin
broadcast event into the installed SDK: the prior account panel disappears,
unknown-session feedback is shown, and a reload can restore the fictional
persisted session. This does not exercise a live Supabase service.

Known Auth events with contradictory payloads (for example, `TOKEN_REFRESHED`
with null or `SIGNED_OUT` with a session) also enter unknown state rather than
inferring a sign-in or sign-out. A later valid event can restore state. This
assumption follows the installed SDK's event emission paths and should be
rechecked on SDK upgrades; it is not a guarantee about other SDK versions.

The signed-in account overview links to `/studio/` and explains that the Studio
profile is separate and reviewed independently. The link does not query or
assert whether this account has a Studio profile, its review status or its
eligibility to submit games. It does not expose GitHub PR links or change
profile storage. Browser tests use fictional mocked sessions.

While a Studio profile save or submission request is pending, the profile
fields are temporarily disabled and a localized status is shown. The fields
become editable again after a response or local timeout; an uncertain write
still requires a separate check and acknowledgement before another write.
The profile RPC response is checked against its expected shape: save returns a
UUID (matching the existing profile on update); submit and review return void.
A missing or unexpected response is treated as an unknown outcome, not a failed
or rolled-back write, and is not retried automatically. A refresh cannot fence
a delayed commit. These checks validate client feedback, not authorization or
proof that a server response is truthful; browser tests intercept fictional
traffic rather than exercising real PostgREST.

The Studio profile's explicit refresh asks for confirmation when the current
form differs from the last loaded profile (including a new draft). Cancelling
does not start a read. If the previous save is uncertain, refresh remains
available without that prompt because the uncertainty flow preserves the draft
and requires a separate acknowledgement before another write. A confirmed
refresh may still replace edited fields with the latest stored profile. This
warning covers the in-panel refresh. For changed drafts, uncertain or pending
profile writes, a browser beforeunload warning is also requested on document
unload. Browsers control whether a warning is shown (and its wording), and
may not show it, especially on mobile. The Studio profile panel asks for confirmation on its own directory link
when there is a changed draft or a pending or uncertain write. The Studio page also asks before its sign-out button when the profile form
is changed or its write is pending or uncertain; cancelling does not sign out.
The game submission and version proposal forms also show a localized pending
status during the request, distinct from success and uncertain outcomes.
The same directory link also warns for a game submission or version proposal
draft, and Studio sign-out warns for either. A version proposal draft or pending
or uncertain proposal action requests a browser beforeunload warning too.
The shared header and footer logos and footer navigation links also ask before
client-side navigation away from Studio with any of these risks. Same-page and
modified-click navigation (such as opening a new tab) is not blocked. This
does not intercept browser back/forward, programmatic navigation, other links,
or externally caused account changes; those can still discard unsaved work.
These warnings are not autosave, cancellation of dispatched requests, or a
server-side concurrency guarantee. Tests use
mocked browser traffic.


Session observer compatibility: an auth callback event not recognized by the
current client clears the displayed account and reports an unknown session,
even if it carries a session-shaped object or null. A later recognized event
can recover. This fail-closed behavior may require a client update if Supabase
adds a new event. It is local presentation fencing, not authentication or a
guarantee that already-dispatched requests are cancelled.

When an unrecognized or contradictory auth event clears the local identity,
the session observer suppresses that event's error if its clearing callback
synchronously processes a newer recognized event or disposes the observer.
This reentrancy protection is tested with a synthetic callback; it is not a
claim that real SDK events commonly arrive in that order and does not resolve
the documented initialization-time storage-error ambiguity.
