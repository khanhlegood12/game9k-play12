# Studio category and description — local demo

This is a **development-only, fictional preview**, not the live submission form. It does not log in, submit a game, create a category, approve anything or publish a PR. Form values exist only in the browser tab and are discarded on reload; the normal language selector can save the language preference in local storage. Do not enter private or real game information.

To run it locally, supply the project's usual development environment and explicitly opt in:

```sh
STUDIO_SUBMISSION_DEMO=1 npm run dev
```

Open `/studio-submission-demo/`. Search existing categories, then choose one or the proposal option; when there is no match, an explicit button can select the proposal; searching alone does not change the selection, and a proposal is never treated as an existing category; enter English and, when the interface language is not English, the current language's description. Switching languages keeps draft text in memory. Previewing the data lets you simulate the admin editing a proposed category name/key or searching for and selecting an existing category. Proposed names matching an existing label in any supported language are rejected in the preview. Changing form data, the interface language, or the simulated admin decision invalidates any stale preview.

The route calls `notFound()` outside development, on Vercel production, or without the explicit opt-in. The preview does not prove that real authentication, database rules, idempotent submission, catalog synchronization, review, PR creation or deployment are ready. Those components must be integrated and reviewed separately before this feature is enabled for users.

In the real Studio form, searching an unmatched category now explicitly says that new-category proposals are not yet available and that the search text will not be submitted. The current category remains selected. This is a limitation notice, not a proposal submission feature; the development-only preview retains its separate simulated proposal option.

In the real form the limitation notice is always visible and associated with both the search input and category selector, including when a search returns other matching categories. The development-only proposal selector does not display this production limitation.

The admin simulation displays the exact English and, where supplied, one local description with language and text direction metadata. It is only a fictional in-memory preview, not an admin endpoint or evidence that real review data is available; text is rendered as text, not HTML. Editing the form or changing language removes the preview until the user previews again.

The simulated admin can select a presentation language independently of the Studio form. This changes only the local review labels and text direction, not the submitted description languages, saved site language, proposed name, category decision or form fields. A change to the Studio language or form still invalidates the snapshot. This selector is a demo tool, not a real admin account preference.

After a simulated category decision, a separate fictional catalog display lets a viewer choose any supported language. It models the offline publisher's source-linked description files and uses the catalog's description lookup: English and the supplied local description display in their own languages, while missing translations display the English source with the fallback notice and English language metadata. Existing category labels come from the checked-in local catalog; a proposed category uses the reviewed name. This is not a real catalog snapshot, category reservation, PR or publication.

For an existing-category submission, the simulated admin starts with the exact submitted category instead of the first category in the list. A missing or unknown category starts unselected and requires an explicit choice; known alias keys are retained rather than silently converted. The admin may switch to another existing category for the game, but no existing category-name editor is shown. These are demo behaviors, not a live review workflow.

The local preview rejects NUL and malformed UTF-16 in descriptions and proposed or reviewed category names, and rejects control characters or overlong raw names before trimming. This catches inputs that cannot safely round-trip through PostgreSQL text. It is a local guard, not a substitute for database validation or a guarantee that JavaScript and PostgreSQL classify every Unicode character identically.
