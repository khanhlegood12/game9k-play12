const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const groups = require('../data/studio-form-groups.json');
const languages = require('../data/studio-translations.json');

test('studio form groups are translated for every supported language', () => {
  assert.deepEqual(Object.keys(groups).sort(), Object.keys(languages).sort());
  for (const [lang, labels] of Object.entries(groups)) assert.ok(labels.length === 2 && labels.every(x => x.trim()), lang);
});
test('studio form keeps its fields and validation in semantic groups', () => {
  const text = fs.readFileSync('app/components/studio-client.js', 'utf8');
  const form = text.split('<form onSubmit={submit}')[1].split('</form>')[0];
  assert.equal((form.match(/<fieldset disabled=\{busy\} className="studio-form-group">/g) || []).length, 2);
  assert.match(form, /<legend>\{formGroups\[0\]\}<\/legend>/);
  assert.match(form, /<legend>\{formGroups\[1\]\}<\/legend>/);
  for (const field of ['studio_name','titolo','url','img','form.categoria','form.desc']) assert.ok(form.includes(field), field);
  assert.match(form, /<LimitedTextarea label=\{st\[9\]\} lang=\{lang\} required maxLength=\{3000\}/);
});
