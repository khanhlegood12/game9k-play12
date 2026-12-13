const { test } = require('node:test');
const assert = require('node:assert/strict');
const games = require('../data/games.json');
const translations = require('../data/descriptions-multilingual.json');
const notices = require('../data/description-fallback-notices.json');
const fs = require('node:fs');
const viDescriptions = require('../data/descriptions-vi.json');
const englishDescriptions = require('../data/descriptions-en.json');
const {checkMultilingual}=require('./helpers/description-catalog-contract');
const { translatedGameDescription } = require('../lib/game-description');
test('legacy 2048 translations remain complete; marked English sources may be partial', () => {
  checkMultilingual(games,viDescriptions,translations,englishDescriptions);
});
test('fallback notices and source validation prevent misleading descriptions', () => {
  for (const lang of ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']) assert.ok(notices[lang]);
  const source = fs.readFileSync('app/catalog.js','utf8');
  const game = games.find(g => translations[g.url]);
  assert.equal(translatedGameDescription(null, 'vi', viDescriptions, translations), null);
  assert.equal(translatedGameDescription(game, 'vi', viDescriptions, translations), viDescriptions[game.url].vi);
  assert.equal(translatedGameDescription(game, 'ja', viDescriptions, translations), translations[game.url].ja);
  assert.equal(translatedGameDescription({...game, desc: 'changed'}, 'ja', viDescriptions, translations), null);
  assert.equal(translatedGameDescription({...game, url: 'not-present'}, 'fr', viDescriptions, translations), null);
  assert.match(source, /fallbackNotices\[lang\]/);
});

test('games with incomplete provider descriptions do not invent details', () => {
  for (const title of ['2048 Prism','NumNum']) {
    const game = games.find(g => g.titolo === title);
    assert.equal(game.desc, 'del gioco completa');
    assert.match(translations[game.url].en, /has not supplied a detailed description/);
  }
});
