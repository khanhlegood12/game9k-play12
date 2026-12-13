# Read-only catalog evidence experiment

`lib/studio-multilingual-catalog-reader-experiment.js` is an **unwired experiment**, not an importer, publication gate or release. It reads through an injected `get` function; it does not directly use network access, credentials, Supabase or GitHub writes. Never accept an arbitrary client-supplied `get` or evidence as authoritative. Its only current callers are fictional tests.

Given a separately authenticated and bounded GitHub GET transport, the experiment reads `main`, fetches the named commit and recursive tree, reads `data/categories.json` and `data/translations.json` through their blob IDs, validates regular-file mode, sizes, base64, Git blob hashes, UTF-8 and the bounded fixture schema, then rereads `main`. It fails closed if the two observations differ or evidence is malformed. The existing experimental read transport restricts host, endpoint shape, response size and request method; the test uses a fictional fetch implementation. The fixture builder rejects invalid groups, duplicate aliases, ambiguous slug/alias identities and missing labels.

## Important limits

- This code relies on an authenticated GitHub API transport and trusts the commit/tree JSON returned by that API. It does **not** independently recompute Git commit or tree object hashes, verify signatures, enforce repository protection, validate source ownership, or prove that a local fixture came from GitHub. Blob hashing detects a mismatch against the tree's asserted blob ID, not an untrusted fabricated tree.
- Reading `main` twice is not an atomic snapshot lock: main can change after the last read or change and return to the same SHA between reads. There is no base-SHA merge fence or durable link between the read and a database transaction. Do not use the result to authorize a PR, merge or release.
- Only category and translation files are read. No complete route/domain inventory, catalog/game contents, descriptions, deployment config or reserved paths are established. JavaScript/PostgreSQL/ICU normalization and confusable characters remain unresolved. Missing or partial GitHub data fails closed but cannot prove correctness of supplied content.
- There is no trusted fixture importer, database grant, PostgREST integration, admin permission check, stable cross-system publication lifecycle, production staging or rollout/rollback. The legacy multilingual claim remains blocked. The earlier reservation and recheck documents contain further limitations. No live GitHub or Supabase data was accessed for this experiment.

## Local tests

`tests/studio-multilingual-catalog-reader-experiment.test.js` uses invented API objects and a mock GET transport to test ref movement, malformed trees/blobs, bounds, mode, UTF-8 and ambiguous catalog content. One test copies that fictional fixture into an isolated PGlite database with test-only grants, verifies collision and recheck behavior, and confirms the legacy claim is still blocked. This is not a production importer or end-to-end GitHub/PostgREST test.
