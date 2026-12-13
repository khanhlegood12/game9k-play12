https://www.playcombo.it/

# Giochi PlayCombo / Game9K

Questo repository Game9K è un fork che include anche un frontend Next.js e altre funzionalità descritte sotto. Il progetto PlayCombo originale è disponibile su [playcombo.it](https://www.playcombo.it/).

## Descrizione

Strumenti e pagine per il catalogo di giochi HTML5 di [PlayCombo](https://www.playcombo.it/). I convertitori preparano i feed, `motore-playcombo-v4.js` mostra le schede nel browser, e la cartella `src/` contiene i modelli delle pagine del sito.

## Workflow

1. Apri un convertitore nel browser e incolla il feed (JSON).
2. Controlla il feed con `validate-feed.js` prima di usarlo.
3. Copia l'elenco generato nella pagina della categoria, dentro `src/`.
4. La pagina carica il motore, che filtra, pagina e apre i giochi.

## Contenuto del repository

* `convertitore-avanzato-v2.html`: convertitore HTML con validazione. Prepara il feed da incollare nella pagina.
* `convertitore-FUNZIONANTE.html`: convertitore HTML più corto, per lo stesso lavoro di parsing.
* `validate-feed.js`: controllo da terminale. Uso: `node validate-feed.js <file.json>`.
* `motore-playcombo-v4.js`: motore delle schede. Paginazione, ricerca, righe della home e apertura del gioco.
* `blocco-nav-fluttuante.html`: blocco fisso con il logo e la lente di ricerca.
* `src/`: modelli HTML delle pagine. Ci sono `home.html`, `arcade.html`, `puzzle.html`, `sparabolle.html`, `match-3.html`, `mahjong.html`, `quizzzz!.html`, `girls.html`, `sport.html`, `corse.html`, `carte e memori.html`, `super bubble shoots.html`, `avventura.html`, `platform.html`, `2048.html`, `Stickman.html`, `Giochi .io.html`, `Giochi multiplayer.html` e `Giochi shooting.html`.

## Come utilizzare

1. Apri `convertitore-avanzato-v2.html` (oppure `convertitore-FUNZIONANTE.html`) nel browser, incolla il feed e copia il risultato.
2. Incolla l'elenco nella pagina giusta dentro `src/`.
3. Collega `motore-playcombo-v4.js` a quella pagina.
4. Se ti serve il logo fisso con la lente, usa `blocco-nav-fluttuante.html`.
5. Prima di pubblicare, controlla la pagina nel browser: ricerca, cambio categoria e apertura di un gioco.

## Fork e ripubblicazione

I fork sono benvenuti. Se ripubblichi il progetto o un sito basato su questo codice, tieni il credito ad Antonio Prosperi e a PlayCombo con un link a https://www.playcombo.it/. Non presentarlo come il PlayCombo ufficiale e sostituisci gli ID partner di GamePix e GameMonetize con i tuoi. Un breve messaggio prima della pubblicazione è gradito.

## Licenza

MIT License. Copyright (c) 2026 Antonio Prosperi. Vedi [LICENSE](LICENSE).

Altri documenti: [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [CHANGELOG.md](CHANGELOG.md).

## Catalog maintenance CI

The **Catalog maintenance** GitHub Actions workflow runs daily at 02:17 UTC and can also be started under Actions → Catalog maintenance → Run workflow (after the workflow is on the default branch). It creates review artifacts; it does **not** publish games, edit files, remove games, or open a pull request automatically.

To enable new-game discovery, add the HTTPS JSON feed URLs as repository Actions secrets named `GAMEPIX_FEED_URL` and `GAMEMONETIZE_FEED_URL` in Settings → Secrets and variables → Actions. Use the feed URLs supplied by each provider, including any partner parameters. Do not commit them to the repository. Each source is optional; an unconfigured source is reported as such. A feed fetch or parse error marks the job as failed while still uploading reports when available.

Download the `catalog-review` artifact from the workflow run:

- `summary.json`: feed status and counts.
- `new-games.json`: normalized games with a title, HTTP(S) game URL and image, deduplicated against existing URLs. These are **candidates only**; review the content, provider terms, categorization and functionality before adding them to the relevant catalog pages and homepage.
- `link-results.json`: sampled URLs and the catalog files containing them. Only two consecutive HTTP 404/410 responses are marked for review; 403, rate limiting, timeouts, 5xx and other failures are inconclusive. A 200 response does not prove that an embedded game works. Check candidates manually before removing them from every relevant page.

The workflow samples 100 unique URLs per day, rotating through the catalog. The link check accepts only the game hosts currently found in the catalog (`play.gamepix.com`, `html5.gamemonetize.co`, `cdn.htmlgames.com`, and `play.famobi.com`); other hosts and redirects are inconclusive. Update the allowlist if you add a trusted provider. HTTP checks may be blocked or differ from real browser/iframe behavior; use manual gameplay checks as well.

Run locally with Node.js 20 or later: `node --test tests/catalog-maintenance.test.js` and `node scripts/catalog-maintenance.js`. Optionally set the feed URL environment variables and `LINK_CHECK_LIMIT`. Generated `maintenance-report/` is not part of the source catalog.

## Next.js and GitHub Pages

There are two independent frontends in this repository:

- **Vercel:** the Next.js App Router application in `app/`. Use the Next.js framework preset, repository root, and the default `npm run build` command. Run `npm ci && npm run dev` locally. The prebuild/predev script derives `data/games.json` from the `listaGiochi` array in `index.html`, so the Next.js catalog currently contains the same 467 homepage entries, not the full catalog under `src/`. Game assets and iframe content remain hosted by their providers. The Next.js version provides its own grid, search, categories, pagination, recent games and player; it does not reproduce every feature or category page of the original WordPress site.

Vercel deployment policy and release preparation are described in [Vercel deployment policy](docs/vercel-deployment-policy.md). The Git policy only takes effect when the relevant revision is recognized by Vercel.
- **GitHub Pages:** `.github/workflows/pages.yml` publishes the standalone `index.html`, `languages.js`, and `motore-playcombo-v4.js` from `main` using GitHub Actions. Set Pages source to **GitHub Actions** in repository settings. The static homepage category selector and category rows filter the homepage catalog locally, as in the Next.js frontend. The workflow runs after changes reach `main` or via manual dispatch.

The two interfaces are maintained separately. When changing the game list, update `index.html` and rebuild the Next.js application; translations for the Next.js interface are in `data/translations.json`, while the static interface uses `languages.js`.

### Vietnamese game descriptions

The Next.js game preview uses manually translated Vietnamese descriptions from `data/descriptions-vi.json` when Vietnamese is selected. Entries are keyed by game URL and retain the original source text: if that text changes, the UI falls back to the source and marks the translation as unavailable until reviewed. The current catalog is covered; entries without a meaningful source description display a Vietnamese notice instead. Newly added games continue to show the original description with a notice until translated. Add new entries alongside the exact current source text and run `npm test`.

## Studio publishing and funding (prototype)

The Next.js-only `/studio/`, `/admin/review/` and `/funding/` pages provide a Supabase-backed submission and interest prototype. They are not part of the standalone GitHub Pages frontend. Studio accounts can submit the existing `titolo`, `url`, `img`, `desc`, `categoria` format, and view their own status; admins can reject with a reason. Studios can propose a funding round for a version of their submitted game; an admin must approve it before it becomes public. Admins can also create rounds directly, and authenticated users can register interest. No payments or investments are processed.

**Important:** Admin-to-GitHub PR creation requires the GitHub App and database migration below. The admin page can refresh the GitHub PR status and, after confirmation, close or merge the submission PR. External GitHub changes are reflected when an admin refreshes the status; there is no automatic webhook sync. No submission is published before a merge. This remains a prototype: production use needs end-to-end authorization tests, abuse prevention, monitoring and moderation procedures.

To configure a selected Supabase project, review and apply `supabase/migrations/20261205000000_studio.sql`; set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the deployment environment (publishable client key, never a service-role key). Enable email authentication and configure confirmation redirects in Supabase. Provision admin access only from a trusted database console by inserting the authenticated user's UUID into `public.game9k_admins`; users cannot grant themselves admin access. The migration uses row-level security: studio users see only their own submissions, admins can inspect submissions and reject via a checked RPC, and interest records are visible only to the submitting user and admins. Do not apply this migration blindly to an existing production database. End-to-end behavior must be verified against the chosen project before deployment.

Reference research: [Arcade Hub](https://github.com/SimonSaysGiveMeSmile/arcade-hub) uses a serverless review queue; its repository did not include a license at the time of review, so no source code was copied. [Open Collective frontend](https://github.com/opencollective/opencollective-frontend) and [API](https://github.com/opencollective/opencollective-api) illustrate a separate funding platform architecture; this prototype is only an expression-of-interest workflow and does not implement their financial operations.

### Google sign-in

The Next.js account, studio, funding and admin pages offer Google OAuth through Supabase Auth, as well as the existing email/password sign-in. One authenticated account can play or submit as a studio; choosing or signing in with Google never grants administrator permissions. Admin access requires an explicit entry in `game9k_admins` for the verified user ID, provisioned by a trusted operator. Do not grant it based on browser-provided metadata.

Google OAuth requires configuration before it works: in Google Cloud, set up the OAuth consent screen and a Web application OAuth client, with the Supabase callback URL from Authentication → Sign In / Providers → Google as an authorized redirect URI. In Supabase, enable the Google provider and enter the client ID and secret **in the Supabase dashboard**, not in source control or chat. Add the exact application redirect URLs (`/account/`, `/studio/`, `/funding/`, `/admin/review/`) for each approved preview and production origin to Supabase Auth's redirect allowlist, and set the Site URL appropriately. Configure the public Supabase URL and publishable key in the Vercel environment and redeploy; never expose a service-role key. Complete a real sign-in/sign-out and role isolation test before treating the feature as operational.

### GitHub App for admin review PRs

This integration is server-side only, and targets `khanhlegood2/giochi-playcombo` and `main`. An admin must review the PR on GitHub and explicitly confirm before merging it from the admin page. The studio description is copied to both the source catalog and Vietnamese description. Studios should provide Vietnamese; admins must check and manually correct the text before merging.

1. Create a GitHub App in the owner's GitHub settings (GitHub Apps → New GitHub App). Set the homepage to the Game9K site, disable webhook if not used, and choose **Only on this account**. Grant repository permissions **Contents: Read and write**, **Pull requests: Read and write** (Metadata read-only is automatic). No other permissions are required.
2. Install the app on **only** `khanhlegood2/giochi-playcombo`. Record its App ID from the App settings and installation ID from the installation settings URL. Generate a private key in the App settings.
3. In Vercel project settings → Environment Variables, set `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, and `GITHUB_APP_PRIVATE_KEY` for the desired environments. Store the private key as a sensitive server-side variable; never use a `NEXT_PUBLIC_` prefix and never commit or send it in chat. The PEM can use literal newlines or escaped `\n`. Redeploy after changes.
4. After reviewing, apply `supabase/migrations/20261206000000_submission_pr.sql` followed by `supabase/migrations/20261206000001_rpc_revoke_anon.sql` to the target database. Keep the original studio migration applied first. The RPCs check admin membership server-side and reserve the submission before interacting with GitHub. If a request fails after reservation, use the retry button; the deterministic branch and PR are reused. A PR closed without merging requires manual resolution.
5. Test with an authorized admin and a non-admin, a disposable submission and the installed app. Confirm non-admins cannot create PRs, retries do not duplicate PRs, and no game is published before an explicit merge. Do not merge a test PR. Test role isolation and rejection as well. GitHub branch protection must allow the app to create submission branches while retaining human review on `main`.

After a PR is closed or merged outside the admin page, an admin must refresh its status on the admin page. Closing a PR on GitHub directly may leave no rejection reason in the studio view. Multiple PRs edit the same catalog files and may require conflict resolution. Never put a Supabase service-role key or GitHub App private key in client-side variables.

For PR review actions, apply `supabase/migrations/20261206000002_pr_review.sql` after the previous migrations. The merge button requires a refreshed head commit and GitHub uses that SHA as a precondition. Test authorization, protected-branch requirements and recovery after GitHub or database failures before production use. GitHub App contents write permission permits merging; configure branch protection and app bypass rights carefully.

PRs created after this change include all Studio form fields and the verified Supabase ID of the admin who initiated PR creation. Admin merge/close actions post a GitHub comment with that admin's ID and optional approval note or required rejection reason, respectively. The repository is public: these fields, IDs and notes become public; never submit secrets or private contact details. Actions performed directly on GitHub are not attributed by this feature. Existing PR bodies are not backfilled. If GitHub changes state but posting a comment or database sync fails, retry the same action with the same note and verify both GitHub and Studio. Comment duplicate prevention is best-effort, not transactional under simultaneous requests.

### Funding proposal rollout

The version-specific proposal workflow requires migration `20261209000000_funding_proposals.sql` before the updated Studio/Admin UI is deployed. A Studio can choose any of its own submitted games, including one not yet published; this workflow does not assert that the game is published. One pending or approved proposal is allowed per submission and case-insensitive version; rejected versions may be resubmitted. The server records a game/studio snapshot, protects proposals with owner/admin RLS, and atomically creates an open interest round only when an authenticated admin approves. Rejection requires a reason. Existing admin-created rounds remain unchanged. Interest remains informational only, with no payment or investment processing. Failed or timed-out actions are uncertain and should be checked before retrying.

Tests use isolated PostgreSQL and mocked browser services, not real registrations or production authorization. Review and apply the migration to the intended Supabase project before deploying the UI, and separately verify a real Studio/admin session and production deployment. Inspired by [PostgREST transaction semantics](https://github.com/PostgREST/postgrest/blob/62ad97665eac8f306826a6474774dc0b2402b2a2/docs/references/transactions.rst); the administrator decision and round creation occur within one database transaction.

The Funding proposal migration was applied to the intended Supabase project; Supabase recorded it as `20261209130839_game9k_funding_proposals` (the repository migration has a different version). Metadata checks confirmed RLS is enabled, anonymous reads and RPC execution are denied, and authenticated direct insertion is denied. No real proposals or interest registrations were created for testing. This does not verify the deployed frontend or real-user authorization end to end; reconcile migration histories before using automatic migration push.

A Studio can copy an owned rejected funding proposal into a new local draft for revision. Copying does not submit or alter the reviewed record; replacing a nonempty draft requires confirmation, and the Studio must explicitly submit the new proposal for another admin review. The UI restores focus to the description field, using controlled textarea state as described in [React's textarea reference](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react-dom/components/textarea.md). The database remains authoritative and existing uncertainty warnings do not imply a failed write.

The admin Funding proposal list defaults to pending reviews, with an explicit switch to all proposals for history. Filtering happens in the browser after a successful authorized read and before the existing eight-item pagination; it is not an authorization boundary or a realtime guarantee. Loading failures remain distinct from an empty queue. The workflow was informed by [GitHub CLI's PR list](https://github.com/cli/cli/blob/ba1007a6a81227d9f4b7980fa89f5978ee1e9414/pkg/cmd/pr/list/list.go), which defaults to open items and supports an all-state filter.

Admin Funding approval and rejection ask for confirmation naming the game and version before dispatch. Cancel leaves the decision and rejection text unchanged. This follows the general confirmation step used by [GitHub CLI's pull-request merge command](https://github.com/cli/cli/blob/ba1007a6a81227d9f4b7980fa89f5978ee1e9414/pkg/cmd/pr/merge/merge.go); the database still independently verifies admin identity and pending status. The confirmation is not a guarantee against stale data or an uncertain network result.

Studio and admin can explicitly refresh their Funding proposal list without navigating away. Refresh does not submit a proposal or clear an uncertain-action warning. If a refresh fails, already displayed rows remain visible but their review/copy actions are disabled until a successful read. This separates stored data from revalidation errors, as in [SWR's revalidation state handling](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts). A successful refresh is only a point-in-time read, not proof that an earlier ambiguous write cannot still arrive.

An authenticated admin can close an open Funding round after confirming its game and version. The security-definer RPC checks the expected admin identity and only changes an open round to closed; the public closed card and prior interest records remain. New registrations and closure serialize on the round row after the interest-fence migration; a registration that locks first can commit before closure, while one waiting behind a committed closure is rejected. This cannot recall information already shared. Network errors remain uncertain and refresh does not prove that a delayed write cannot still commit. This is interest registration only, not a financial transaction. See [Open Collective's account mutation authorization and archive flow](https://github.com/opencollective/opencollective-api/blob/e626475ea08307f7951188cd9536f4526c9e2a0e/server/graphql/v2/mutation/AccountMutations.ts) for a related administrative lifecycle pattern; this implementation does not archive accounts or handle money. Apply the close-round migration before deploying its UI; isolated SQL and mocked browser tests do not establish live behavior.

The close-round RPC was applied to the intended Supabase project as migration `20261209135021_game9k_close_funding_round`; the repository migration has a different version. Metadata checks confirmed anonymous execution is denied and authenticated execution is granted; the function itself checks admin membership. No live round was closed for testing. Reconcile migration histories before using automatic migration push.

The Studio form flags an exact already-loaded pending or approved proposal for the selected game and version before another submission, and offers list refresh if its status has changed. This is an advisory local check: a failed read, other case variants, database collation, concurrent clients or a late write can differ. The database's partial unique index is authoritative, as explained in [PostgreSQL's unique-index documentation](https://github.com/postgres/postgres/blob/7b26e7981ae4ee99c42bd1ac6dec42c53a039e5c/doc/src/sgml/indices.sgml). Rejected versions can be submitted again; checking does not send any write.

The funding-interest insert trigger shares a row lock with the close operation while preserving the existing insert API and RLS checks. Isolated multi-session PostgreSQL tests cover close-first, insert-first, rollback and cross-user rejection. This is informed by [PostgreSQL READ COMMITTED row-lock and predicate-recheck semantics](https://github.com/postgres/postgres/blob/7b26e7981ae4ee99c42bd1ac6dec42c53a039e5c/doc/src/sgml/mvcc.sgml). A transaction holding the row lock can delay the other operation; cancellation or timeout is not proof of rollback. The trigger does not apply to past records, remove interest, handle payments, or prevent privileged database operators from bypassing controls.

The interest-close fence was applied to the intended Supabase project as `20261209142748_game9k_funding_interest_close_fence`; the repository migration has a different version. Metadata checks confirmed the trigger is enabled and its function cannot be called directly by anonymous or authenticated roles. No live interest or funding round was changed for testing. Reconcile migration histories before using automated migration push.

When an interest submission has an uncertain outcome, the Funding card offers a read-only list refresh and a self-check for the current account and round, including after a refreshed card becomes closed. These reads do not repeat the registration, clear the uncertainty, or prove that a delayed request cannot still complete; an existing registration's saved content may differ from the draft. The self-check remains scoped by the authenticated account and existing RLS. This follows the idea of refreshing related reads after mutations in [TanStack Query's source documentation](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/invalidations-from-mutations.md), without assuming an uncertain write succeeded.

The Funding interest form bounds its local wait for a submission to 20 seconds and passes an abort signal to Supabase; an error, timeout, or interrupted wait is reported as an uncertain outcome rather than an automatic retry. The draft is retained. Session change or unmount cancels the local wait and the identity fence prevents a stale result updating a new session. A local abort cannot guarantee that the server did not commit, so users should use the read-only checks and avoid assuming a retry is safe. This uses the abort-signal interface documented in [Supabase's PostgREST client source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts); the browser test uses fictional intercepted requests, not production registrations.

The admin's legacy Funding round creation also bounds the local request wait at 20 seconds, uses the Supabase abort-signal interface, and keeps the draft and unknown-outcome warning on timeout or failure. Refreshing the list is read-only and cannot prove a delayed creation will not still complete; the operation is not retried automatically. Changing sessions or unmounting cancels local waiting without guaranteeing server rollback. The client pattern was checked against [Supabase's PostgREST abort-signal source](https://github.com/supabase/supabase-js/blob/4804bc062079f6e39e867beb63820ad8a6257bcf/packages/core/postgrest-js/src/PostgrestTransformBuilder.ts); browser coverage intercepts fictional requests only.

Funding proposal submission and review already use a bounded local wait; their action state is now also scoped to the current effect instance, so cleanup of an old instance cannot unlock or overwrite a newer action. This follows [React's effect cleanup lifecycle](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useEffect.md). Mocked browser coverage exercises a stalled submission, late result, read-only refresh, and sign-out. Abort or timeout still cannot prove that a server-side write did not commit; the UI does not automatically retry.

In the admin-only Funding registration list, valid registration timestamps are displayed in the selected language with an explicit UTC timezone; missing or unparseable dates are omitted. This uses the already-selected `created_at` field, does not change access permissions or create any new record, and retains the eight-item pagination. The formatting approach was informed by [FormatJS's formatted-date tests](https://github.com/formatjs/formatjs/blob/f27a108dbb4cd8fda493bf27f5a4479ac69a0e6d/packages/react-intl/tests/unit/components/date.test.tsx), including handling non-finite date values; browser tests use fictional intercepted data.

Admins can filter the loaded Funding interest registrations by round before eight-item pagination; changing the filter returns to the first page. Round identifiers distinguish identical game/version names, and registrations whose round is not in the loaded list remain selectable. This is a client-side view of already-authorized, loaded data, not a server search or a guarantee that the list is current; a read error may leave older data visible. The filter resets when the signed-in identity changes. The filter design was informed by [GitHub CLI's explicit PR list filters](https://github.com/cli/cli/blob/ba1007a6a81227d9f4b7980fa89f5978ee1e9414/pkg/cmd/pr/list/list.go); mocked browser tests use fictional registrations only.

The admin Funding registration section offers an explicit read-only refresh of both rounds and interest registrations. It retains the selected round filter; when the registration read fails and earlier records remain visible, an accompanying warning says they may be stale. The refresh is a point-in-time view and does not prove whether an in-flight registration will later complete. It reuses the existing session-fenced bounded read and authorization checks; no funding records are created or modified by refreshing. This follows the related-read refresh principle in [TanStack Query's source documentation](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/invalidations-from-mutations.md). Browser tests use fictional intercepted data only.

Visitors can explicitly refresh the Funding rounds list without writing. While refreshing, or after a failed round read, registering interest is disabled for retained cards and a failed read warns that they may be stale; entered contact and message remain in the mounted page. A successful refresh re-enables registration only for rounds still shown as open. This is a point-in-time client safeguard, not proof the round remains open or that a request was cancelled; the database remains authoritative. The existing list loader also rechecks admin access and refreshes registrations for an admin. This is informed by [SWR's source](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts) on revalidation and handling stale requests/errors. Browser tests use fictional intercepted traffic.

When the admin registration view cannot match a round from the loaded round list, it now says the round information is unavailable rather than claiming it was deleted, and displays the round identifier to distinguish records. A successful refresh can restore the title and version. This does not prove why the data was missing or change server permissions. The distinction was informed by [PostgREST's treatment of absent embedded resources](https://github.com/PostgREST/postgrest/blob/62ad97665eac8f306826a6474774dc0b2402b2a2/docs/references/api/resource_embedding.rst); the browser test uses fictional intercepted records and a simulated read failure.

Funding registration timestamps are checked for a real calendar date, valid clock fields and an explicit known offset before UTC formatting. This avoids JavaScript silently normalizing an impossible date such as February 30 into March; invalid values are omitted. Common PostgreSQL offset formats and leap years are covered. The validation approach was informed by [validator.js's strict ISO date validation](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isISO8601.js); this display check does not change or certify database records.

The admin Funding proposal queue can filter its loaded records by pending, approved, rejected, or all statuses. Filtering happens before the existing eight-item pagination and changing filters returns to the first page; reviewed rows remain read-only. The default remains pending and this client-side view does not replace server authorization or guarantee live updates. The pattern is informed by [GitHub CLI's explicit PR state filters](https://github.com/cli/cli/blob/ba1007a6a81227d9f4b7980fa89f5978ee1e9414/pkg/cmd/pr/list/list.go). Browser checks use fictional intercepted records.

The Studio and admin Funding proposal cards display valid submission and review timestamps from the existing proposal record in UTC with twelve-language labels. Review time is shown only for approved or rejected proposals; missing or invalid timestamps are omitted. The existing owner/admin RLS still controls access, and these timestamps do not prove publication or payment. Formatting and finite-date checks follow the approach considered in [FormatJS's date tests](https://github.com/formatjs/formatjs/blob/f27a108dbb4cd8fda493bf27f5a4479ac69a0e6d/packages/react-intl/tests/unit/components/date.test.tsx); browser tests use fictional intercepted data.

While Funding proposal records are refreshing, the owner/admin list now announces loading in the selected language and marks retained records as potentially stale; a failed read preserves the same warning. Admin review and copying rejected drafts remain disabled while loading or after a failed read. Existing proposal submission and database uniqueness rules are unchanged. This handling of cached data during revalidation was informed by [SWR's source](https://github.com/vercel/swr/blob/8148ef012fd5b317d1e8ec2da4b2ca0673f63c0f/src/index/use-swr.ts). Mocked browser tests simulate a held request and failed read, not live funding data.

A Funding close-round request already had a bounded local wait; it is now also locally cancelled on identity change or component unmount, with stale completion fenced from the next session. A timeout remains an unknown result and no automatic retry occurs. Aborting local waiting does **not** guarantee that a dispatched close was rolled back or that the round is still open. This use of cooperative cancellation was informed by [TanStack Query's cancellation guide](https://github.com/TanStack/query/blob/d03679b8f634106d013b7ebafcfaaa44116a8667/docs/framework/react/guides/query-cancellation.md); the browser test intercepts fictional requests and does not close a real round.

Funding rounds, interest registrations and proposals are fetched in separate offset batches. Since concurrent changes between batches can repeat a row, each completed Funding list now rejects duplicate or missing row IDs and uses the existing read-error/stale-data handling instead of accepting a partial or contradictory list. This is only a detectable-integrity check: unique IDs do **not** prove that no rows were skipped or that batches share a snapshot. Supabase remains authoritative. The pagination design was checked against [PostgREST's pagination documentation](https://github.com/PostgREST/postgrest/blob/62ad97665eac8f306826a6474774dc0b2402b2a2/docs/references/api/pagination_count.rst); mocked browser tests simulate a duplicate across two pages without real writes.

The admin Funding registration list supports a local, case-insensitive substring search on contact email, combined with its round filter before eight-item pagination. It searches only the already-loaded authorized records, sends no search query to the server, and resets on identity change. No match does not prove no record exists on the server, especially after a failed or stale read. Search is not authorization or email identity verification. The filtering pattern was informed by [GitHub CLI's list-search source](https://github.com/cli/cli/blob/ba1007a6a81227d9f4b7980fa89f5978ee1e9414/pkg/cmd/pr/list/list.go); browser tests use intercepted fictional data.

The footer links to `/family/`, a clearly labeled, public **fictional preview** of the family invitation, suggested-game, participation and activity screens. The separate account link goes to the existing account page; signing in does not enable these family capabilities. All sample interactions stay in React memory and reset on reload; do not enter personal information. No actual invitation, family link, suggestion, verified completion or child's progress is recorded. The planned audience is 13+, and self-declaration is not age or guardianship verification. Family SQL remains an undeployed draft, subject to privacy, authorization and consent review. Design reference: [family-app's invitation migration](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql) separates invitation, acceptance and membership; no code was copied and this preview sends no invitations.

The public family preview now begins with no sample link, so either the sample parent or player can initiate an illustrative invitation and the other can accept or decline. Both sides' confirmation remains simulated; no real account, identity, invitation or data is created. Refresh resets the sample. This separation of invitation and acceptance was informed by [family-app's invitation migration](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql); no code was copied and the security design differs.

The public family preview includes translated three-step guidance for the sample invitation, suggestion and participation screens, plus an in-page link to the sample invitation when it is available. It explicitly notes that example points are not proof of completion or development. The guidance is inspired by the separation of invitation and acceptance in [family-app's invitation source](https://github.com/marymeljoyce/family-app/blob/154b11e4228ce91b45c4e3b863dcee2bd1a133f5/supabase/migrations/20261129000000_family_invites.sql); it remains a fictional interface and neither accepts real invitations nor verifies identity or consent. The browser test blocks external requests and exercises all twelve language labels.

The family preview also offers a real, user-initiated copy button for the generic same-origin `/account/` address. It includes no referral code, current URL query, family identity or invitation token; the person must send it themselves. It does not create an account, send an invitation, track referrals or link family members. Clipboard access may be unavailable or return late; after a five-second local wait the UI reports an unconfirmed outcome and provides the account-page link for manual copying. A timeout cannot undo a late clipboard write. The pattern was checked against [MDN's Clipboard.writeText documentation](https://github.com/mdn/content/blob/b297ba85a56e97216e42a1b39068239e21408f79/files/en-us/web/api/clipboard/writetext/index.md). Tests use a stubbed clipboard and fictional requests.

The account page now links to the clearly labeled family preview before or after sign-in. The link is independent of the current session and does not create a relationship or enable family features. The separate sign-in/account handling was compared with [Supabase's Next.js account example](https://github.com/supabase/supabase/blob/0b3fa1e9d511c814c6a4b5f6e27f9ef25092eeff/examples/user-management/nextjs-user-management/app/account/page.tsx); this project does not copy the example's authorization implementation. Browser tests use a fictional intercepted account, not a production login.

### Studio profiles and public directory

Studio users can create a private draft profile (name, description and optional
HTTPS website), save edits and submit it for review. Admins can approve, reject
with a reason, suspend with a reason or return a suspended profile to review.
Only approved profiles appear in `/studios/`, eight per page. Changing an
approved profile returns it to pending review and removes it from the directory
until approved again. Studio owners and admins can inspect the profile's audit
history; the public directory exposes neither account IDs nor moderation notes.
Approval is moderation of profile content, not proof of identity or rights.

The backend checks account and revision for each mutation so an admin cannot
approve an older version after a concurrent edit. Failed or timed-out writes
are uncertain; use the read-only refresh before deciding whether to retry.
The directory uses offset pages: concurrent changes can move records across
pages, so completeness across multiple reads is not guaranteed.

This is an **additive first step**, not complete parity with the reference
project: profile approval is not a prerequisite for submitting games; existing
submissions are not linked or backfilled and are never renamed. Existing game
PR review, approval, deployment verification and Funding workflows remain
separate. The website is user-provided and is not verified for safety. No
payment, identity verification or automatic game publication is introduced.

The schema is `supabase/migrations/20261212000000_studio_profiles.sql`. It was
applied to the configured Supabase project as remote migration
`20261210002325_game9k_studio_profiles`; the repository and remote migration
versions differ, as with earlier Funding migrations. Reconcile migration history
before any automated migration push. This migration did not backfill data or
create real profiles. Isolated RLS and real local PostgreSQL concurrency tests,
plus mocked browser tests, do not replace a live authenticated end-to-end test.

The implementation references the user-provided [game9k-play Studio profile](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js)
and [Studio directory migration](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261212000000_studio_directory.sql).
The schema and review actions here use revision-checked decisions and do not
copy that migration's submission gate or backfill. UI text was adapted from
that repository; the submission workflow remains unchanged.

### Studio architecture

See [Studio C4 diagrams](docs/studio-c4.md) for the context, containers, components, profile code, trust boundaries and known gaps. The additive `20261213000000_link_studio_submissions.sql` associates new submissions with the owner's approved profile at insert time when one exists; it does not backfill old submissions, enforce profile approval, or change the submitted Studio name. Apply only after checking the target migration history and reviewing deployment impact.

For the current Supabase project, the link migration was applied through the management API as `20261210003503_link_studio_submissions`; reconcile this version difference before any automated migration push. Existing rows were not backfilled.

Studio and admin submission cards display whether a profile association was recorded. A linked profile was approved at submission time, but may no longer be approved; this does not approve or publish the game. Missing links include older submissions, submissions made without an approved profile, and links cleared on profile deletion. The UI does not show the PR link to Studio, but the current database table-level SELECT grant allows an authenticated owner to query their own `pr_url` directly. Because the repository is public, links are also discoverable on GitHub. Hiding the URL at the data API boundary requires redesigning the admin and server verification paths before revoking that grant; it is not yet implemented.

Admin submission lists and PR-management reads now use `game9k_admin_submissions()`, which checks admin membership server-side; its migration was applied to the current project as `20261210011315_admin_submission_read` (repository version `20261214000000`). This is preparation only: the legacy owner SELECT and owner reconciliation endpoint still expose the PR URL. Reworking verification, deploying compatible Edge/server code and testing authorization are necessary before revoking the old grant. Public GitHub PRs remain discoverable even after such a change. Reconcile migration histories before automated migration deployment.

The reconciliation endpoint supports a transitional protocol 2: after authorization and GitHub verification it returns a random nonce and SHA-256 commitment to the canonical PR URL, rather than the URL itself. The updated Edge source privately reads the stored URL with its service role, verifies the commitment, and uses the existing URL/status-fenced RPC. The commitment is not encryption: public PR URLs may be guessed. Protocol 1 is deliberately still available for the currently deployed Edge function, so this change alone does **not** hide PR URLs. Deploy the Edge change only after the protocol-2 server deployment is READY, verify service-role table privileges and authorized reconciliation, then separately remove protocol 1 and redesign publication verification before changing column grants. See `docs/studio-c4.md`.

`reconcile-submission` Edge protocol 2 was deployed as version 2 after the protocol-2 application deployment was promoted; an authenticated production E2E has not been run. Reconciliation and publication server code now discovers the unique generated PR by submission branch and checks its URL and status against `game9k_submission_pr_matches` before verification; ambiguous/mismatched PRs fail closed. This avoids the server's direct `pr_url` column read but does not remove the old grant or protocol 1. The comparison RPC is a **boolean guessing oracle**, not a confidentiality boundary, and public GitHub PR URLs remain discoverable. Remote migration `20261210012453_submission_pr_match` corresponds to repository `20261215000000_submission_pr_match`; reconcile histories before automated migration deployment.

The repository now removes the legacy URL-bearing reconciliation response and includes `20261216000000_submission_column_grants.sql`, which removes direct authenticated table-level `SELECT` and grants a fixed list excluding `pr_url`. Apply this migration only after the URL-free reconciliation and PR-verification application is promoted and Edge v2 is active. Admin access uses its checked RPC; service_role must retain its own SELECT. This affects integrations using `select *` on the submissions table, which must select permitted columns instead. A public GitHub PR and the boolean matching oracle remain discoverable. Test owner/admin/service paths and recovery after rollout; authenticated production E2E has not yet been performed.

For the deployment gate, read-only privilege checks and emergency compatibility rollback, see [Submission PR URL rollout](docs/submission-privacy-rollout.md).
