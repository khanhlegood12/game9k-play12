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
