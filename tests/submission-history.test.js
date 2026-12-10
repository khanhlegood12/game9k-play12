const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/submission-history-translations.json');
const languages = require('../data/studio-translations.json');

test('review history is translated and keeps the studio on its own record', () => {
  assert.deepEqual(Object.keys(translations).sort(), Object.keys(languages).sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 5 && values.every(v => v.trim()), lang);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  const studio = client.split("mode === 'studio' && user &&")[1].split("mode === 'admin' && user &&")[0];
  assert.match(studio, /<details className="submission-history">/);
  assert.match(studio, /event\.submission_id===i\.id/);
  assert.match(studio, /event\.event_type==='snapshot'/);
  assert.match(studio, /event\.event_type==='approval_note'/);
  assert.doesNotMatch(studio, /href=\{i\.pr_url\}/);
  assert.match(client, /generation !== loadGeneration\.current/);
});

test('history is owner or admin readable and only records real transitions', () => {
  const sql = fs.readFileSync('supabase/migrations/20261207000000_submission_history.sql','utf8');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /s\.studio_user_id = auth\.uid\(\) or public\.game9k_is_admin\(\)/);
  assert.match(sql, /revoke all on public\.game9k_submission_history from public, anon, authenticated/);
  assert.match(sql, /new\.status is distinct from old\.status/);
  assert.match(sql, /'snapshot', status/);
  assert.match(sql, /create unique index game9k_submission_history_approval_once/);
  assert.match(sql, /on conflict do nothing/);
  assert.match(sql, /perform public\.game9k_sync_submission_pr/);
  const route = fs.readFileSync('app/api/admin/manage-pr/route.js','utf8');
  assert.match(route, /game9k_sync_submission_pr_with_note/);
  assert.match(route, /body\.action === 'merge' && result\.status === 'pr_merged'/);
});

test('a reason supplied on a retry is retained even if the PR was already closed', () => {
  const sql = fs.readFileSync('supabase/migrations/20261207000001_history_reason_updates.sql','utf8');
  assert.match(sql, /new\.rejection_reason is distinct from old\.rejection_reason/);
  assert.match(sql, /new\.status in \('rejected', 'pr_closed'\)/);
});

test('studio reads its own status without fetching or showing PR links', () => {
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  const studio = client.split("mode === 'studio' && user &&")[1].split("mode === 'admin' && user &&")[0];
  assert.doesNotMatch(studio, /i\.pr_url/);
  assert.match(client, /select\('id,studio_name,titolo,url,img,desc,categoria,status,rejection_reason,created_at,studio_profile_id'\)/);
  assert.match(client, /rpc\('game9k_admin_submissions'\)/);
  assert.match(client, /\.eq\('studio_user_id', u\.id\)/);
  assert.match(studio, /\['pr_open','pr_closed','pr_merged'\]\.includes\(i\.status\)/);
  const status = require('../data/studio-status-translations.json');
  assert.deepEqual(Object.keys(status).sort(), Object.keys(languages).sort());
  for (const [lang, labels] of Object.entries(status)) assert.ok(labels.length === 6 && labels.every(s => s.trim()), lang);
  assert.match(client, /mode === 'studio' \? studioStatusTranslations\[lang\]/);
});
