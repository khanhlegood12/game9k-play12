const { test } = require('node:test');
const assert = require('node:assert/strict');
const games = require('../data/games.json');
const enDescriptions = require('../data/descriptions-en.json');
const viDescriptions = require('../data/descriptions-vi.json');
const multilingual = require('../data/descriptions-multilingual.json');
const { translatedGameDescription } = require('../lib/game-description');

test('every current catalog game has a source-validated English description', () => {
  for (const game of games) {
    const item = enDescriptions[game.url];
    assert.equal(item?.source, game.desc, game.titolo);
    assert.ok(item.en.trim(), game.titolo);
    // Explicit English-source provenance is optional for legacy games, but a
    // present marker must match the exact source, not a translation of it.
    if (Object.hasOwn(item,'sourceLanguage')) {assert.equal(item.sourceLanguage,'en',game.titolo);assert.equal(item.en,game.desc,game.titolo)}
    assert.equal(translatedGameDescription(game, 'en', viDescriptions, multilingual, enDescriptions), item.en);
    if (game.desc === 'del gioco completa') assert.match(item.en, /has not supplied a detailed description/);
  }
  for (const url of Object.keys(enDescriptions)) assert.ok(games.some(game => game.url === url), url);
});

test('English copy is never reused for a changed or new source', () => {
  const game = games[0];
  assert.equal(translatedGameDescription({...game, desc:'Nội dung mới'}, 'en', viDescriptions, multilingual, enDescriptions), null);
  assert.equal(translatedGameDescription({...game, url:'https://example.invalid/new'}, 'en', viDescriptions, multilingual, enDescriptions), null);
});

test('the studio submission uses a manually translated English description', () => {
  const game = games.find(g => g.id === 'studio-dda3ef34-52d8-4447-b0f4-9536d464b522');
  assert.equal(enDescriptions[game.url].en, 'campus 3D 4.0.0 racing');
});
