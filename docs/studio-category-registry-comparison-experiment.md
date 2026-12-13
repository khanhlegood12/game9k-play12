# Offline catalog/registry comparison — not synchronization

`lib/studio-category-registry-comparison-experiment.js` and `scripts/compare-studio-category-registry-experiment.js` compare supplied local catalog JSON against a supplied flat list of registry keys. They are **read-only, unwired experiments**, not an importer, migration, deployment check, or authority to publish. They do not connect to GitHub or Supabase and never add, remove or rename a key.

On the checked-in catalog and the repository's preparatory 16-key registry, the comparison finds one catalog-only key: `jigsaw-puzzles`, an **alias of the existing `puzzle` group**, not a proposed category. The fixed legacy database CHECK and PR validator do not currently allow that alias as a submitted key. Do not automatically add it: aliases, canonical categories, published routes, old clients and database validation have different roles. This observation says nothing about the live registry or live data.

The optional CLI accepts only local regular UTF-8 JSON files, each within its size limit. The registry file must be a JSON array of keys, not credentials or submission data. For example, using independently prepared **fictional** files:

```sh
node scripts/compare-studio-category-registry-experiment.js categories.json translations.json registry-keys.json <catalog-sha> <observed-main-sha>
```

The SHA strings must be equal and lowercase, but both are supplied by the caller: equality does not authenticate either observation, verify a Git tree or prove that `main` or the registry stayed unchanged. An ABA ref change is possible. A registry read and GitHub read cannot be made atomic by this tool, and the returned result may be stale immediately. It checks schema, duplicate keys, ambiguous slug/alias identities, and same-language label collisions under trim/NFKC/JavaScript lowercasing. This is not full Unicode/ICU/confusables validation. It does not inspect routes, existing submissions, deployment state, source signatures, database privileges or retention.

**Equal flat key sets are not equal catalogs.** The registry contains no category grouping or label history. A test moves two aliases between groups while keeping all keys unchanged; this comparison returns the same result. Thus even an empty diff cannot establish catalog identity, safety, release readiness or a correct import. A future trusted, synchronized protocol must handle pinned source provenance, group identity, atomic writes, currentness, deletions, concurrent submissions and rollback. No automatic reconciliation should be inferred from this output.

Tests use checked-in/fictitious JSON, a disposable PGlite database and a temporary CLI fixture. They validate malformed/duplicate data, label and alias conflicts, different SHA strings, no mutation and the alias-reassignment counterexample. No live project, production data, browser credentials or network is used. Staging remains blocked by its entitlement; do not upgrade or bypass that restriction.

A second offline comparison can examine two caller-supplied catalog snapshots and detect the alias reassignment counterexample when both groupings are available. Its SHA inputs still do not prove history or freshness; it does not replace the registry comparison or enable synchronization. See `docs/studio-category-catalog-comparison-experiment.md`.
