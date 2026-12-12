const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/funding-translations.json');
test('funding translations cover all supported languages and text keys', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 34 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('funding page uses translated hero, rounds, interest and admin controls', () => {
  assert.match(fs.readFileSync('app/funding/page.js','utf8'), /<FundingHero \/>/);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  for (let i=2; i<=25; i++) assert.ok(client.includes(`ft[${i}]`), `missing ${i}`);
  for (const i of [26,27,29,31]) assert.ok(client.includes(`key: ${i}`), `missing message ${i}`);
  assert.match(client, /fundingUncertain\[lang\]/);
});

test('interest form is accessible per round and feedback remains beside its form', () => {
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(client, /<details className="funding-interest"><summary>\{ft\[11\]\}/);
  assert.match(client, /fundingInterestMessages\[i\.id\]/);
  assert.match(client, /\[id\]: uncertain/);
  assert.match(client, /fundingRoundMessage/);
});

test('funding cards surface the availability status with the round title', () => {
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  const round = client.split('className="studio-card funding-round"')[1].split("i.status==='open'")[0];
  assert.match(round, /className="studio-submission-heading"/);
  assert.match(round, /i\.game_title/);
  assert.match(round, /i\.version/);
  assert.match(round, /<StatusLabel status=\{i\.status\}>/);
  assert.match(round, /i\.studio_name/);
  assert.match(round, /i\.description/);
});

test('funding feedback appears beside its source and load errors do not imply empty lists', () => {
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  const funding = client.split("mode === 'funding' && <>")[1];
  const rounds = funding.split('<h2 tabIndex={-1} ref={fundingRoundsHeadingRef}>{ft[2]}</h2>')[1].split('</section>')[0];
  const form = funding.split('<h2>{ft[13]}</h2>')[1].split('</section>')[0];
  const interests = funding.split('<h2>{ft[11]}</h2>')[1].split('</section>')[0];
  assert.match(rounds, /fundingRoundError/);
  assert.match(rounds, /!fundingRoundError \|\| items\.length > 0/);
  assert.match(form, /fundingRoundMessage/);
  assert.match(interests, /fundingRegistrationError/);
  assert.match(interests, /!fundingRegistrationError \|\| registrations\.length > 0/);
});

test('round creation fields are grouped and translated without changing their values', () => {
  const labels = require('../data/funding-form-groups.json');
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(translations).sort());
  for (const [lang, label] of Object.entries(labels)) assert.ok(label.trim(), lang);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  const form = client.split('<form className="studio-form" onSubmit={addRound}>')[1].split('</form>')[0];
  assert.equal((form.match(/<fieldset disabled=\{busy\} className="studio-form-group">/g) || []).length, 2);
  assert.match(form, /<legend>\{formGroups\[0\]\}<\/legend>/);
  assert.match(form, /<legend>\{fundingFormGroups\[lang\]\}<\/legend>/);
  for (const field of ['studio_name','game_title','version','round.description','round.status']) assert.ok(form.includes(field), field);
  for (const status of ['draft','open','closed']) assert.ok(form.includes(`value="${status}"`), status);
  assert.match(form, /fundingNoticeTone\(fundingRoundMessage.key\)/);
});

test('interest registrations group contact details and preserve message formatting', () => {
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  const interests = client.split('<h2>{ft[11]}</h2>')[1].split('</section>')[0];
  assert.match(interests, /className="studio-card funding-registration"/);
  assert.match(interests, /<dl><dt>\{ft\[25\]\}<\/dt><dd><bdi>\{r\.contact\}<\/bdi><\/dd><\/dl>/);
  assert.match(interests, /r\.message && <p className="funding-registration-message" dir="auto">\{r\.message\}<\/p>/);
  assert.match(interests, /relatedRound\?\.game_title \|\| ft\[24\]/);
  const css = fs.readFileSync('app/components/studio.css','utf8');
  assert.match(css, /\.funding-registration-message \{[^}]*white-space:\s*pre-wrap/);
});
