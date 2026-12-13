const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const groups = require('../data/categories.json');
const translations = require('../data/translations.json');
const { validateSubmission } = require('../lib/submission-catalog');

test('Studio presents one unique translated option per category group', () => {
  const source = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(source, /<StudioCategorySearch\b/);
  const component = fs.readFileSync('app/components/studio-category-search.js', 'utf8');
  assert.match(component, /value=\{group===selected\?value:group\.keys\[0\]\}/);
  assert.match(component, /labels\[group\.index\]/);
  const {findStudioCategories}=require('../lib/studio-category-search');
  for(const [lang,labels] of Object.entries(translations)){
    assert.deepEqual(findStudioCategories(groups,labels[13],'').map(g=>g.keys[0]),groups.map(g=>g.keys[0]),lang);
  }
  const keys = groups.map(g => g.keys[0]);
  assert.equal(new Set(keys).size, groups.length);
  for (const [lang, labels] of Object.entries(translations)) {
    const names = groups.map(g => labels[13][g.index]);
    assert.equal(new Set(names).size, groups.length, lang);
  }
});
test('all canonical categories are valid for database and publication', () => {
  const sql = fs.readFileSync('supabase/migrations/20261205000000_studio.sql','utf8');
  const valid = sql.match(/categoria text not null check \(categoria in \(([^)]+)\)\)/)[1].match(/'[^']+'/g).map(s => s.slice(1,-1));
  const submission = {id:'1fc7e244-83b1-4008-a81f-88ef9f62abb1',titolo:'Game',url:'https://example.com/game',img:'https://example.com/image',desc:'Description'};
  for (const group of groups) {
    assert.ok(valid.includes(group.keys[0]), group.keys[0]);
    assert.doesNotThrow(() => validateSubmission({...submission, categoria:group.keys[0]}));
  }
});
test('existing provider aliases still resolve to their translated group label', () => {
  const source = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(source, /groups\.find\(g => g\.keys\.includes\(key\)\)/);
  for (const alias of ['jigsaw-puzzles','soccer','solitaire']) assert.ok(groups.some(g => g.keys.includes(alias)), alias);
});
