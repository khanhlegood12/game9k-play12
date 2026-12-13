# Comparing two supplied catalog snapshots — offline experiment

`lib/studio-category-catalog-comparison-experiment.js` and `scripts/compare-studio-category-catalogs-experiment.js` are **read-only, unwired experiments**. They do not fetch GitHub, inspect Supabase, synchronize a registry, create a category or authorize publication. They compare two caller-supplied pairs of catalog and translation files and report observed key additions/removals, changes to the first key, slug or index for shared keys, and exact per-language label changes for shared first keys.

Unlike a comparison against a flat registry, this detects the tested case where `soccer` and `solitaire` are moved between groups while the set of keys remains identical. It also reports a change in the order of group keys that changes the first key. A first key is merely a matching anchor, **not a permanent category identity**: if it changes, the tool reports the key-identity changes but does not guess how to pair old and new labels. Reviewers must inspect such cases manually. Exact label changes are reported even when normalization makes the strings equivalent. Malformed snapshots, ambiguous group identities, same-language normalized label collisions and contradictory contents under the same claimed SHA fail closed.

For local **fictional** files, run:

```sh
node scripts/compare-studio-category-catalogs-experiment.js old-categories.json old-translations.json <old-sha> new-categories.json new-translations.json <new-sha>
```

The CLI reads bounded regular UTF-8 files and does not alter them. The SHAs are untrusted caller-supplied strings; even equal strings are not evidence of a Git commit, ancestry, GitHub history or freshness. A different SHA does not prove later history. Equal claimed SHA with different supplied file text is rejected, but matching text does not authenticate anything. The tool never locks GitHub or a database, and results can become stale immediately.

It examines only category groups, key aliases, slugs, indices and the twelve category-label arrays. It does not compare game rows, labels elsewhere in translations, route definitions, Vercel configuration, database rows, registry permissions, source signatures or all Unicode confusables. Its normalization may differ from PostgreSQL ICU. Equal results do not imply semantic identity or a safe release. In particular, there is no durable cross-system revision or rollback strategy. A trusted snapshot acquisition, history validation, full synchronization protocol, authorized staging and independent release review remain necessary.

Synthetic tests cover alias reassignment with unchanged flat keys, canonical-key reorder, category additions/removals, slug/index and exact label changes, malformed data, contradictory SHA claims and the offline CLI. They do not contact external services or demonstrate production readiness.
