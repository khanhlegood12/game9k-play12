# Open-source references for the game portal, Funding and Family

This is a research shortlist, not a security audit, legal opinion, integration approval, or a ranking by stars alone. Priority reflects relevance to this repository, maturity signals and architectural fit. Repository READMEs describe intended behavior; no project below has been independently audited or installed as part of this research. Review the exact version, dependencies, assets and licenses before reuse. No third-party code or game assets are copied here.

## 1. Browser game portal and creator launchpad

| Reference | Relevance | Limitations / license |
| --- | --- | --- |
| [PlayMore](https://github.com/yusufkaraaslan/play-more) | Browser-first publishing, searchable catalog, developer pages and optional separate game origin are close to our portal and Studio workflow. Inspect upload validation and isolation as design topics. | MIT; the project describes itself as alpha and has a small community. Its features are claims to verify, not production guarantees. A separate game origin and a sandbox need their own threat model. |
| [Indie Game Platform](https://github.com/AliMoradpourArani/indie-game-platform) | Creator/admin review states, discovery, rule-based suggestions and audit concepts fit Studio. | MIT; small project. Its payment gateway is simulated; do not treat its checkout or “production-ready” wording as evidence of readiness. |
| [Playnite](https://github.com/JosefNemec/Playnite) | Mature reference for library organization, filters, metadata and extensibility. | MIT; it is a Windows desktop launcher, not a browser-game hosting backend. Account integrations and game rights still have separate terms. |
| [Heroic Games Launcher](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher) | Reference for library, install/update states and platform compatibility messaging. | GPL-3.0; desktop launcher rather than web portal. Consult license expertise before incorporating code. |

Game engine source licenses do not automatically license the game, graphics, music, trademarks or distribution of builds. Untrusted HTML/ZIP requires size limits, validation, a separate origin, restrictive sandbox/CSP and security testing; iframe isolation alone is not a certification.

## 2. Funding and project transparency

| Reference | Relevance | Limitations / license |
| --- | --- | --- |
| [Open Collective](https://github.com/opencollective/opencollective), [frontend](https://github.com/opencollective/opencollective-frontend), [API](https://github.com/opencollective/opencollective-api) | Highest-priority model for project pages, contributions, expenses, approvals and transparent financial history. Next.js frontend and PostgreSQL-backed API are also useful architectural references. | MIT according to repository metadata; it is not a game-specific equity or investment platform. Fiscal hosting, payments, taxes and local regulation are separate operational decisions. |
| [OpenRaise](https://github.com/ossycodes/openraise) | Campaign discovery, creator verification and donation/payout workflow for comparison. | AGPL-3.0; repository describes early development. Do not assume any payment or identity provider is available in Vietnam or production-ready. |
| [CrowdFund](https://github.com/Exygy/CrowdFund) | A simple older crowdfunding model for historical comparison. | MIT; old CakePHP project with little recent activity, not a recommended production base. |

Current Funding work collects expressions of interest and uses isolated draft SQL/client experiments; it does **not** accept payments, hold funds, offer equity, or have approved financial/legal operations. Reuse ideas first. Idempotency is scoped to a request key, not a global duplicate guarantee, and the direct insert path still bypasses the draft. See [the experiment and rollout gates](funding-round-idempotency-draft.md).

## 3. Family, playtime and child-appropriate discovery

| Reference | Relevance | Limitations / license |
| --- | --- | --- |
| [ActivityWatch](https://github.com/ActivityWatch/activitywatch) | Mature local-first time tracking; useful for learning active/idle time, interval aggregation, export and deletion. | MPL-2.0. It can capture application/window titles and browser URLs; **do not collect these by default** for children. Estimates are not proof of attention or learning. It is not a parental-consent solution. |
| [schirmziit](https://github.com/JorisM/schirmziit) | A small, transparent family-oriented example: shared time summaries and visible child participation rather than hidden monitoring. | Apache-2.0; small project, with device-specific installation and platform constraints. Its own documentation says it does not enforce blocks or limits. No independent safety audit established here. |
| [malcontent](https://github.com/endlessm/malcontent) | Model for per-content attributes and parent-set thresholds, including non-violent risks such as social interaction. | Linux-specific fork; repository metadata identifies LGPL-2.1, but individual components have different licenses (including GPL); review each component. It is not a web safety guarantee or a verified source of game ratings. |
| [ScreenGuard](https://github.com/adambie/screenguard) | Compare visible warnings, schedules, per-app limits and offline behavior. | AGPL-3.0; Linux/systemd agent, not a browser-only solution. Do not claim that our site can control or track other apps or devices. |

Our `/family/` experience is currently an in-memory mock, not verified child/guardian enrollment or production monitoring. Before any real child data: establish legal basis and age/guardian verification appropriate to each jurisdiction, child-visible notices and meaningful consent where required, least-privilege access, retention/deletion, secure account recovery and an independent security/privacy review. Prefer a minimal on-site game session summary over collecting full browsing history, screenshots, messages, location or keystrokes. Unknown or missing content metadata must not be represented as an authoritative child-safety rating.

## 4. Recommendation methods

| Reference | Relevance | Limitations / license |
| --- | --- | --- |
| [Recommenders](https://github.com/recommenders-team/recommenders) | MIT-licensed examples and evaluation methods for content-based and collaborative recommendations; useful for offline baselines, ranking metrics and cold-start comparisons. | Research tooling, not a child-safe recommendation service or a prevalidated model for our catalog. Validate datasets, dependency licenses, safety and bias separately. |
| [game-recsys](https://github.com/rawspec/game-recsys) | Game-specific reference for content matching, cold starts, explainability and offline metrics. | MIT; small research project, not proven production infrastructure. Its external Steam datasets and artwork have separate rights and privacy terms. Do not import them without review. |

**Recommended first approach:** parent/child-selected interests and editorially reviewed catalog attributes; hard-filter excluded and unknown content according to an explicit policy *before* ranking; then show simple explanations, diversity and a non-personalized fallback. Record only minimal, consented signals. Treat appropriateness and source/verification of each attribute separately from ranking; do not infer developmental suitability from engagement or playtime. Evaluate with fictional fixtures first, including missing metadata, unsafe tags, cold start and ability to opt out.

## Suggested next steps

1. **Portal:** inventory every game and its redistribution rights; prototype a reviewed content-metadata schema and isolated play origin without changing live uploads.
2. **Studio/launchpad:** specify review state transitions, accessible reasons and audit history; test authorization and stale/duplicate actions before UI expansion.
3. **Funding:** settle whether the product is interest-only, donations, rewards or regulated investment before designing money movement. Review the existing idempotency draft and actual client/permission cutover; do not apply it to Supabase by default.
4. **Family:** run a privacy and threat-model workshop, decide guardian/child onboarding and data lifetime, then prototype opt-in on-site summaries with fictional data only.
5. **Recommendations:** build an explainable, rule-based offline prototype from reviewed game metadata; compare against a non-personalized baseline before considering ML. No covert behavioral profiling or external child-data export.
