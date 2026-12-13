'use strict';

// Build a reviewable catalog change without evaluating the HTML's JavaScript.
const { extractGames } = require('../scripts/catalog-maintenance');
const {isSubmissionUrl} = require('./submission-url');
const allowedCategories = new Set(['puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman']);

function validateSubmission(s, categories = allowedCategories) {
  if (!s || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.id || '')) throw new Error('Invalid submission ID');
  for (const [field, max] of [['titolo',120], ['desc',3000]]) {
    if (typeof s[field] !== 'string' || !s[field].trim() || s[field].length > max) throw new Error(`Invalid ${field}`);
  }
  for (const field of ['url','img']) {
    if (!isSubmissionUrl(s[field])) throw new Error(`Invalid ${field}`);
  }
  if (!(categories instanceof Set) || !categories.has(s.categoria)) throw new Error('Invalid category');
}

function addSubmissionToCatalog(html, submission, categories = allowedCategories) {
  validateSubmission(submission, categories);
  const games = extractGames(html);
  if (!games.length) throw new Error('Catalog not found or empty');
  const id = `studio-${submission.id.toLowerCase()}`;
  if (games.some(g => g.id === id || g.url === submission.url)) throw new Error('Game already exists in catalog');
  const marker = /\b(?:var|let|const)\s+listaGiochi\s*=\s*\[/.exec(html);
  if (!marker) throw new Error('Catalog not found');
  const start = html.indexOf('[', marker.index);
  // ExtractGames already validates the JSON array. Scan its boundary while respecting strings.
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quoted) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) { end = i; break; }
  }
  if (end < 0) throw new Error('Unterminated catalog');
  const game = { titolo: submission.titolo.trim(), url: submission.url, img: submission.img, desc: submission.desc.trim(), categoria: submission.categoria, id };
  // Prevent user-supplied text from terminating the enclosing script element.
  const json = JSON.stringify(game, null, 4).replace(/</g, '\\u003c');
  return html.slice(0, end) + ',\n' + json + '\n' + html.slice(end);
}
module.exports = { validateSubmission, addSubmissionToCatalog };
