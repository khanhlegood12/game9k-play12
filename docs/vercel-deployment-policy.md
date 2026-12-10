# Vercel deployment policy

## Intended steady state

The root `vercel.json` uses Vercel's `git.deploymentEnabled` branch patterns:
`**` is false and `main` is true. Under Vercel's documented matching rules,
`main` matches the true rule and other branches are disabled. Work and test
locally, batch changes, then push and merge when a production release is
intended. A main merge can trigger an automatic **production** deployment; it
is not a staging or approval gate. Check GitHub/Vercel status and the actual
production alias after a release, rather than treating a merge as proof of
publication.

This setting affects Git-triggered automatic deployments, not manual CLI/API
or dashboard deployments, existing deployments, unrelated projects, or GitHub
Pages. Do not use `ignoreCommand` as a deployment-quota control: Vercel says
canceled deployments from its ignored build step still count toward quotas.
The policy should reduce unwanted branch deploys; it does not impose a daily
cap or prevent deployments by another integration or teammate.

## Pending rollout and release preparation

During rollout, the configuration must be present in the relevant Git revision
and recognized by Vercel. Existing main and older branches may not contain it.
Vercel's behavior
on the first push/merge introducing this file must be verified; do not assume
that the configuration has already prevented a deployment. The previous one-day pause was superseded by the user’s request to batch changes
and release after about 30 minutes. This is not an automatic schedule: check
with the operator when ready. The existing site is not deliberately paused or
unpublished by this policy.

The Vercel project also has a temporary time-limited Build Command override
from the earlier pause attempt. It intentionally fails builds until its cutoff
and runs `npm run build` thereafter, but it does **not** stop deployment
creation or reliably save the daily quota. It remains an override even after
its cutoff and does not automatically rerun failed builds. Before the next
intentional release, inspect the project settings and restore the default
Build Command before the planned release if appropriate; do not expose environment values.
Check whether Vercel's rate limit has cleared. Merge only after the user wants
to release; then inspect the actual result and issue a manual redeploy only if
needed if the release is authorized.

GitHub Pages remains separately disabled; this policy does not enable it.
No Vercel deployment or production E2E was performed to test this local policy.

References: [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration)
and [Vercel project settings, Ignored Build Step](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step).
