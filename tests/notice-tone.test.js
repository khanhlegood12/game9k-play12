const { test } = require('node:test');
const assert = require('node:assert/strict');
const { adminNoticeTone, fundingNoticeTone, authNoticeTone, studioNoticeTone } = require('../lib/notice-tone');

test('review and funding notices reflect results without suggesting an open PR is complete', () => {
  for (const key of [0, 1, 3, 4, 6]) assert.equal(adminNoticeTone(key), 'error');
  for (const key of [2, 5, 7, 8, 9]) assert.equal(adminNoticeTone(key), 'success');
  assert.equal(adminNoticeTone(10), 'info');
  for (const key of [26, 27, 28, 30]) assert.equal(fundingNoticeTone(key), 'error');
  for (const key of [29, 31]) assert.equal(fundingNoticeTone(key), 'success');
  assert.equal(fundingNoticeTone(999), 'info');
});
test('authentication and studio notices distinguish errors, confirmation and success', () => {
  assert.equal(authNoticeTone({ key: 15 }), 'info');
  assert.equal(authNoticeTone({ signOutPending: true }), 'info');
  assert.equal(authNoticeTone({ key: 16 }), 'success');
  assert.equal(authNoticeTone({ detail: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ error: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ loadError: 'failed' }), 'error');
  assert.equal(studioNoticeTone({ success: true }), 'success');
  assert.equal(studioNoticeTone({ uncertain: true }), 'info');
  assert.equal(studioNoticeTone({ pending: true }), 'info');
});

test('authentication feedback stays inside the account panel across task pages', () => {
  const fs = require('node:fs');
  const text = fs.readFileSync('app/components/studio-client.js', 'utf8');
  const panel = text.split('<section className={`studio-panel account-panel')[1].split('</section>')[0];
  assert.match(panel, /authMessage && <p className=\{`studio-message auth-message/);
  assert.match(panel, /authNoticeTone\(authMessage\)/);
  assert.match(panel, /role="status"/);
  assert.match(panel, /onClick=\{googleAuth\}/);
  assert.match(panel, /onClick=\{signOut\}/);
  assert.match(text, /client\.auth\.signOut\(\)/);
});


test('Studio submission pending messages cover supported languages', () => {
 const copy=require('../data/studio-submission-pending.json'),languages=require('../data/studio-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());
 for(const [lang,entry] of Object.entries(copy))for(const key of ['game','proposal'])assert.ok(typeof entry[key]==='string'&&entry[key].trim(),`${lang}:${key}`);
});
