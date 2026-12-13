'use strict';

// Local validation helpers for the proposed submission workflow. These do not
// authorize a category decision or write anything to the database or catalog.
const LANGUAGES = Object.freeze(['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']);
const languageSet = new Set(LANGUAGES);
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// PostgreSQL text and UTF-8 JSON cannot faithfully represent NUL or lone
// UTF-16 surrogates. Reject rather than preview replacement characters.
const wellFormedText = value => typeof value === 'string' && !value.includes('\0') && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);

// Match textarea maxLength and the existing catalog validator (UTF-16 units).
function validateDescriptions(english, localLanguage, localDescription) {
  if (!wellFormedText(english) || !english.trim() || english.length > 3000) throw new Error('Invalid English description');
  if (!languageSet.has(localLanguage)) throw new Error('Invalid description language');
  if (localLanguage === 'en') return { en: english.trim() };
  if (!wellFormedText(localDescription) || !localDescription.trim() || localDescription.length > 3000) throw new Error('Invalid localized description');
  return { en: english.trim(), [localLanguage]: localDescription.trim() };
}

// A UI can keep all form entries in memory while the interface language
// changes, but submits only English and the active language.
function selectDescriptions(drafts, language) {
  if (!drafts || typeof drafts !== 'object' || Array.isArray(drafts)) throw new Error('Invalid description drafts');
  return validateDescriptions(drafts.en, language, drafts[language]);
}

// Local proposal validation only. It does not establish uniqueness or reserve
// a name; those checks belong to a current, authenticated server snapshot.
// Reject both C0 and C1 controls before trimming. PostgreSQL's POSIX
// control class depends on database locale; this is a conservative client
// rule, not a claim of equivalence with every server locale.
function isCategoryNameInput(value) {
  return wellFormedText(value) && !!value.trim() && [...value].length <= 100 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}
function validateCategoryProposal(value) {
  if (!isCategoryNameInput(value)) throw new Error('Invalid category name');
  const name = value.trim();
  if (!name) throw new Error('Invalid category name');
  return name;
}

// The supplied registry must be the reviewed current published catalog, not
// an untrusted Studio proposal. The server must independently enforce review.
function resolveCategoryDecision(registry, decision) {
  if (!Array.isArray(registry) || !decision || typeof decision !== 'object' || Array.isArray(decision)) throw new Error('Invalid category decision');
  const keys = new Set(), slugs = new Set(), names = new Set();
  for (const item of registry) {
    if (!item || typeof item !== 'object' || !Array.isArray(item.keys) || !item.keys.length || !KEY.test(item.slug || '') || typeof item.name !== 'string' || !item.name.trim()) throw new Error('Invalid category registry');
    if (slugs.has(item.slug) || names.has(item.name.trim().normalize('NFKC').toLowerCase())) throw new Error('Duplicate category registry');
    slugs.add(item.slug); names.add(item.name.trim().normalize('NFKC').toLowerCase());
    for (const key of item.keys) {
      if (typeof key !== 'string' || !KEY.test(key) || keys.has(key)) throw new Error('Duplicate or invalid category key');
      keys.add(key);
    }
  }
  if (decision.kind === 'existing') {
    if (typeof decision.key !== 'string' || !keys.has(decision.key)) throw new Error('Unknown category');
    return { kind: 'existing', key: decision.key };
  }
  if (decision.kind !== 'new' || typeof decision.name !== 'string' || typeof decision.key !== 'string') throw new Error('Invalid category decision');
  const name = validateCategoryProposal(decision.name);
  if (decision.key.length > 60 || !KEY.test(decision.key)) throw new Error('Invalid category key');
  if (keys.has(decision.key) || slugs.has(decision.key) || names.has(name.normalize('NFKC').toLowerCase())) throw new Error('Category already exists');
  return { kind: 'new', key: decision.key, name };
}

// Check labels across every published interface language. This is only a local
// preview: the server must use an authenticated current catalog snapshot.
function isPublishedCategoryName(name, categories, translations) {
  if (typeof name !== 'string' || !Array.isArray(categories) || !categories.length || !translations || typeof translations !== 'object' || Array.isArray(translations)) throw new Error('Invalid category labels');
  const needle = name.trim().normalize('NFKC').toLowerCase();
  let found = false;
  for (const language of LANGUAGES) {
    const labels = translations[language]?.[13];
    if (!Array.isArray(labels)) throw new Error('Invalid category labels');
    for (const category of categories) {
      if (!Number.isSafeInteger(category?.index) || category.index < 0 || typeof labels[category.index] !== 'string' || !labels[category.index].trim()) throw new Error('Invalid category labels');
      if (labels[category.index].trim().normalize('NFKC').toLowerCase() === needle) found = true;
    }
  }
  return found;
}

module.exports = { LANGUAGES, isCategoryNameInput, validateDescriptions, selectDescriptions, validateCategoryProposal, resolveCategoryDecision, isPublishedCategoryName };
