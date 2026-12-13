// A translation is usable only while the source description still matches.
function translatedGameDescription(game, lang, viDescriptions, multilingualDescriptions, englishDescriptions = {}) {
  if (!game) return null;
  const item = lang === 'vi' ? viDescriptions[game.url] : lang === 'en' ? englishDescriptions[game.url] : multilingualDescriptions[game.url];
  return item && item.source === game.desc && typeof item[lang] === 'string' && item[lang].trim() ? item[lang] : null;
}
// Treat source language as metadata, never infer it from the characters or the
// interface locale. A stale marker must not label a changed description.
function sourceDescriptionLanguage(game, englishDescriptions = {}) {
  if (!game) return undefined;
  const entry = englishDescriptions[game.url];
  return entry && entry.sourceLanguage === 'en' && entry.source === game.desc && entry.en === game.desc && typeof entry.en === 'string' && entry.en.trim() ? 'en' : undefined;
}
module.exports = { translatedGameDescription, sourceDescriptionLanguage };
