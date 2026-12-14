# GameHub profile and review integration

Reference: [xuankhanh1612/gamehub-backlog](https://github.com/xuankhanh1612/gamehub-backlog), commit `369f049423bd0703f859050721a04027d947eefe`, MIT license; a copy of its copyright and permission notice is in `docs/third-party/gamehub-backlog-MIT.txt`. The reference uses NextAuth, Prisma and IGDB integer IDs. This project uses Supabase auth and a locally built Game9K catalog, so its backend cannot simply be copied as-is. The settings page redirects unauthenticated visitors to sign-in; its authenticated appearance was reviewed from source rather than a logged-in session.

User decisions: public profiles and public reviews by default, with a private profile option; when the profile is private, reviews remain public with the author name; player/parent is a self-declared label, not family-link or identity verification; requested feature scope includes ratings, written reviews, and game status like the reference. The planned audience is 13+. A privacy choice must not claim to have been saved or enforced without a confirmed backend write. Moderation, reporting, abuse prevention, account deletion and clear disclosure that reviews remain public when a profile is private require review before public launch.

`/gamehub-profile-demo/` is a fictional, local-state-only visual and interaction prototype using the distinct URLs from the Game9K homepage and checked-in `src/` category catalogs (currently 5,191 distinct URLs from 6,564 entries), not IGDB. It is not a profile or settings page for real users, does not authenticate, does not persist reviews or settings, and must not be used for personal information. The reference profile has Games/Reviews tabs, four status categories, counts and a public/private profile setting; the prototype adapts that structure to the existing Game9K UI and its local catalog. Nothing is wired into the game dialog or production account.

## Remaining work

- Establish a server-authoritative, collision-safe and durable local game identity and a trusted catalog sync: current generated `id` values and exact URLs need a migration/change strategy; the preview catalog is generated from local files at build time only, not a trusted registry; the browser cannot authorize arbitrary game IDs. Never depend on IGDB.
- Implement persistent profiles (unique usernames, display name, bio, public/private visibility and self-declared role) bound to verified Supabase users. Private profiles and associated records need server-side authorization and race/revocation testing; never expose emails, auth metadata or private rows.
- Implement one review and one game-status row per user/game, ownership-safe create/edit/delete, server-side validation, concurrency and ambiguous-write handling. Enforce the chosen rule that reviews remain public with the author name for private profiles, without exposing other profile fields; communicate it before publication.
- Implement public profile `/user/[username]/`, authenticated `/user/settings/`, game-level review UI and game status, with localized text, accessibility, mobile layout, real empty/error/loading states and abuse reporting/moderation. No fake success when backend is unavailable.
- Verify local and real PostgREST integration, RLS/authz, profiles involving minors, retention/deletion, trusted catalog synchronization, username changes, data migration, and Vercel/Supabase migration history. No production database writes are performed by the prototype.

An inert SQL/profile/review/status and fenced-review experiment now exists in `supabase/drafts/gamehub_profiles_reviews.sql` and `supabase/drafts/gamehub_review_fence.sql`, with unwired adapters and local tests. All client grants remain revoked. See [the storage experiment](gamehub-storage-experiment.md) for the privacy contract, the explicit unfenced-writer counterexample, and release blockers. It does not enable real accounts or reviews.

The offline [local catalog identity experiment](gamehub-catalog-registry-draft.md) checks reviewed UUID/URL alias histories and reports unmapped games; there is no approved registry or trusted database synchronization yet. The current review SQL draft cannot represent its aliases and must not be synchronized from it.

The disposable public-games pagination experiment and its privacy/snapshot limitations are described in [the storage experiment](gamehub-storage-experiment.md). It is not a production profile or a trusted game resolver.

A separate disposable per-game review pagination experiment is documented in [the storage experiment](gamehub-storage-experiment.md), including its cursor linkability and snapshot/privacy limitations. It is not a release-ready public review API.

A disposable report/hide experiment and a demonstrated delete-and-recreate bypass are documented in [the storage experiment](gamehub-storage-experiment.md). It is not effective moderation and must not be deployed.

A follow-up disposable hold experiment closes the tested delete/recreate path only after a successful hide; PostgreSQL also demonstrates a deadlock and a delete-before-hide race. See [storage experiment](gamehub-storage-experiment.md); it is not production moderation.

A further local case and cooperative lock-order experiment narrows the tested delete-before-hide gap but has no evidence or appeals and can hide newer unrelated content; direct writers still deadlock. See [storage experiment](gamehub-storage-experiment.md). It is not release-ready.

The profile demo's Reviews tab includes a fictional report interaction with two fabricated reviews, fixed reason choices, explicit simulated-only confirmation, keyboard focus handling and no text field or report network request. Its state resets when leaving the section or reloading; it is **not** connected to the report/moderation SQL, Supabase or actual users and does not notify moderators. The text is Vietnamese/English with English fallback for other supported interface languages. Real reporting still requires the release blockers above.
