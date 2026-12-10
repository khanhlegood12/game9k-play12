const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('admin PR cards display studio fields for every PR state', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const section = text.split('<h2>{at[9]}</h2>')[1]?.split('</section></>')[0];
  assert.ok(section);
  assert.ok(section.includes("<PaginatedList key={'pr:'+adminSearch}"));
  assert.ok(section.includes('items={adminPrItems}'));
  for (const field of ['i.titolo','i.studio_name','i.desc','i.categoria','i.url','i.img','i.pr_url','i.rejection_reason']) assert.ok(section.includes(field), field);
  assert.ok(section.indexOf('{i.desc}') < section.indexOf("i.status==='pr_open'"));
});

test('studio submission cards show the same game details for all states', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const section = text.split('<h2>{st[11]}</h2>')[1]?.split('</section></>')[0];
  assert.ok(section);
  for (const field of ['i.titolo','i.studio_name','i.desc','i.categoria','i.url','i.img','i.rejection_reason']) assert.ok(section.includes(field), field);
  assert.ok(section.includes('<PaginatedList key={JSON.stringify([submissionSearch,submissionStatus])}'));
  assert.ok(section.includes('items={filteredSubmissions}'));
});

test('status labels and review action styles preserve their existing behavior', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(text, /className="status-label" data-status=\{status\}/);
  assert.ok((text.match(/<StatusLabel status=\{i\.status\}>/g) || []).length >= 4);
  assert.match(text, /className="action-destructive"[^>]*onClick=\{\(\)=>reject\(i\.id\)\}/);
  assert.match(text, /className="action-destructive"[^>]*onClick=\{\(\)=>managePR\(i,'close'\)\}/);
  assert.match(text, /className="action-secondary"[^>]*onClick=\{\(\)=>managePR\(i,'sync'\)\}/);
});

test('rejection reason is disclosed separately without blocking PR creation', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const pending = text.split("i.status==='pending' && <><div className=\"studio-actions\">")[1].split('<h2>{at[9]}</h2>')[0];
  assert.ok(pending.indexOf('createPR(i.id)') < pending.indexOf('<details className="review-rejection">'));
  assert.match(pending, /<summary>\{at\[6\]\}/);
  assert.match(pending, /disabled=\{busy \|\| dataLoading \|\| !!adminLoadError \|\| Object\.hasOwn\(uncertainRejections,i.id\) \|\| Object\.hasOwn\(uncertainPrCreates,i.id\) \|\| !\(reasons\[i.id\] \|\| ''\)\.trim\(\)\}/);
  assert.match(pending, /onClick=\{\(\)=>reject\(i\.id\)\}/);
});

test('open PR merge and rejection remain distinct and preserve the safeguards', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const review = text.split("i.status==='pr_open' &&")[1].split('</article>')[0];
  assert.ok(review.indexOf("managePR(i,'merge')") < review.indexOf('<details className="review-rejection">'));
  assert.match(review, /disabled=\{busy \|\| dataLoading \|\| !!adminLoadError \|\| Object\.hasOwn\(uncertainPrActions,i.id\) \|\| !reviewedHead\(prHeads,i\)\}/);
  assert.match(review, /<summary>\{at\[19\]\}/);
  assert.match(review, /disabled=\{busy \|\| dataLoading \|\| !!adminLoadError \|\| Object\.hasOwn\(uncertainPrActions,i.id\) \|\| !isCanonicalPRUrl\(i.pr_url\) \|\| !\(reasons\[i.id\] \|\| ''\)\.trim\(\)\}/);
  assert.match(text, /window\.confirm\(at\[22\]/);
  assert.match(text, /window\.confirm\(at\[23\]/);
});

test('studio feedback is shown beside its relevant form or submission list', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const studio = text.split("mode === 'studio' && user &&")[1].split("mode === 'admin' && user &&")[0];
  const form = studio.split('<form onSubmit={submit}')[1].split('</form>')[0];
  const list = studio.split('<h2>{st[11]}</h2>')[1];
  assert.match(form, /studioMessage &&/);
  assert.match(form, /studioNoticeTone\(studioMessage\)/);
  assert.match(form, /role="status"/);
  assert.match(list, /studioLoadError/);
  assert.match(list, /role="status"/);
});

test('studio list distinguishes a failed load from an empty list and groups status and links', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const list = text.split('<h2>{st[11]}</h2>')[1].split('</section></>')[0];
  assert.match(list, /!studioLoadError \|\| items\.length > 0/);
  assert.match(list, /className="studio-submission-heading"/);
  assert.match(list, /className="studio-submission-links"/);
  assert.match(list, /<StatusLabel status=\{i\.status\}>/);
  assert.match(list, /i\.rejection_reason/);
});

test('admin review cards expose status and distinct game links consistently', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const admin = text.split("mode === 'admin' && user &&")[1].split("mode === 'funding'")[0];
  assert.equal((admin.match(/className="studio-submission-heading"/g) || []).length, 2);
  assert.equal((admin.match(/className="studio-submission-links"/g) || []).length, 2);
  assert.equal((admin.match(/<SubmissionLink url=\{i.url\} label=\{st\[15\]\} title=\{i.titolo\}/g) || []).length, 2);
  assert.equal((admin.match(/<SubmissionLink url=\{i.img\} label=\{st\[16\]\} title=\{i.titolo\}/g) || []).length, 2);
});

test('studio submission links identify the game for assistive technology', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const studio = text.split("mode === 'studio' && user &&")[1].split("mode === 'admin' && user &&")[0];
  assert.match(studio, /<SubmissionLink url=\{i.url\} label=\{st\[15\]\} title=\{i.titolo\}/);
  assert.match(studio, /<SubmissionLink url=\{i.img\} label=\{st\[16\]\} title=\{i.titolo\}/);
  assert.match(text, /<span className="sr-only"> — <bdi>\{title\}<\/bdi><\/span>/);
});

test('failed review loading is distinct from action feedback and empty queues', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  const admin = text.split("mode === 'admin' && user &&")[1].split("mode === 'funding'")[0];
  assert.match(text, /setAdminLoadError\(error\.message\)/);
  assert.match(text, /setAdminLoadError\(null\)/);
  assert.match(admin, /\{am\[0\]\} \{loadDetail\(adminLoadError\)\}/);
  assert.match(admin, /!adminLoadError \|\| items\.some\(i=>!i\.pr_url\)/);
  assert.match(admin, /!adminLoadError \|\| items\.some\(i=>i\.pr_url\)/);
});

test('review feedback follows its submission while remaining available if it disappears', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(text, /items\.find\(item => item\.id === adminMessage\.itemId\)/);
  assert.match(text, /<bdi>\{reviewedItem\.titolo\}<\/bdi>/);
  assert.match(text, /adminMessage && !reviewedItem && reviewFeedback/);
  const admin = text.split("mode === 'admin' && user &&")[1].split("mode === 'funding'")[0];
  assert.match(admin, /reviewedItem && !reviewedItem\.pr_url && reviewFeedback/);
  assert.match(admin, /reviewedItem\?\.pr_url && reviewFeedback/);
  assert.match(text, /itemId: id/);
  assert.match(text, /itemId: item\.id/);
});

test('review reasons are clearly labelled and preserve mixed-direction text', () => {
  const text = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.equal((text.match(/className="review-reason"/g) || []).length, 3);
  assert.equal((text.match(/<strong>\{st\[17\]\}<\/strong><p dir="auto">\{i\.rejection_reason\}<\/p>/g) || []).length, 3);
  const css = fs.readFileSync('app/components/studio.css','utf8');
  assert.match(css, /\.review-reason p \{[^}]*white-space:\s*pre-wrap/);
});
