const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extractGames } = require('../scripts/catalog-maintenance');
const translations = require('../data/descriptions-vi.json');
const english = require('../data/descriptions-en.json');
const {checkVietnamese}=require('./helpers/description-catalog-contract');

test('Vietnamese descriptions match their source; only marked English sources may omit them', () => {
  const games = extractGames(fs.readFileSync('index.html', 'utf8'));
  checkVietnamese(games,translations,english);
});
