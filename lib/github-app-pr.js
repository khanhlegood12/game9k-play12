'use strict';
const crypto = require('node:crypto');
const { addSubmissionToCatalog, validateSubmission } = require('./submission-catalog');
const { extractGames } = require('../scripts/catalog-maintenance');
const { verifyStudioMergeTrees } = require('./studio-merge-tree');
const { decodeStudioGitHubContent } = require('./studio-github-content');
const { categoryFromSnapshot, assertMatchingPublishedCategory, assertMatchingPublishedCategoryLabels } = require('./studio-published-category');
const OWNER = 'khanhlegood2', REPO = 'giochi-playcombo';
const base = `/repos/${OWNER}/${REPO}`;

function configFromEnv(env) {
  const { GITHUB_APP_ID: appId, GITHUB_APP_INSTALLATION_ID: installationId, GITHUB_APP_PRIVATE_KEY: key } = env;
  if (!/^\d+$/.test(appId || '') || !/^\d+$/.test(installationId || '') || !key) throw new Error('GitHub App is not configured');
  return { appId, installationId, key: key.replace(/\\n/g, '\n') };
}
function appJwt(config) {
  const now = Math.floor(Date.now() / 1000);
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = `${part({alg:'RS256',typ:'JWT'})}.${part({iat:now-60,exp:now+540,iss:config.appId})}`;
  return `${payload}.${crypto.sign('RSA-SHA256', Buffer.from(payload), config.key).toString('base64url')}`;
}
async function api(path, token, method='GET', body) {
  const response = await fetch('https://api.github.com' + path, {
    method, headers: { Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`, 'X-GitHub-Api-Version':'2022-11-28', 'Content-Type':'application/json' },
    ...(body ? {body:JSON.stringify(body)} : {}), signal: AbortSignal.timeout(20000), redirect:'error'
  });
  if (!response.ok) { const e = new Error(`GitHub request failed (${response.status})`); e.status = response.status; throw e; }
  return response.status === 204 ? null : response.json();
}
// Recursive trees may be large. Cap bytes while streaming, even when the server
// omits or lies about Content-Length; do not follow redirects.
async function readRecursiveTree(treeSha, token) {
  if (!/^[0-9a-f]{40}$/i.test(treeSha || '')) throw new Error('Invalid tree SHA');
  const response = await fetch(`https://api.github.com${base}/git/trees/${treeSha}?recursive=1`, {
    method:'GET', headers:{Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`, 'X-GitHub-Api-Version':'2022-11-28'},
    signal:AbortSignal.timeout(20000), redirect:'error'
  });
  if (!response.ok || !response.body) throw new Error('GitHub tree unavailable');
  const max = 16 * 1024 * 1024, length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > max)) { void response.body.cancel().catch(()=>{}); throw new Error('GitHub tree too large'); }
  const reader = response.body.getReader(), chunks=[]; let size=0;
  try {
    for (;;) { const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>max)throw new Error('GitHub tree too large'); chunks.push(value); }
  } catch (error) { void reader.cancel().catch(()=>{}); throw error; }
  let text; try { text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks.map(x=>Buffer.from(x)),size)); return JSON.parse(text); }
  catch { throw new Error('Invalid GitHub tree'); }
}
async function installationToken(config) {
  const result = await api(`/app/installations/${config.installationId}/access_tokens`, appJwt(config), 'POST', {repositories:[REPO], permissions:{contents:'write',pull_requests:'write'}});
  return result.token;
}
async function content(path, ref, token) {
  if (!['index.html','data/descriptions-vi.json','data/categories.json','data/translations.json'].includes(path) || !/^[0-9a-f]{40}$/i.test(ref || '')) throw new Error('Invalid GitHub file reference');
  const response = await fetch(`https://api.github.com${base}/contents/${path}?ref=${encodeURIComponent(ref)}`, {
    method:'GET', headers:{Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`, 'X-GitHub-Api-Version':'2022-11-28'},
    signal:AbortSignal.timeout(20000), redirect:'error'
  });
  return decodeStudioGitHubContent(response);
}
function codeBlock(value) {
  const text = JSON.stringify(value, null, 2);
  const longest = Math.max(0, ...Array.from(text.matchAll(/`+/g), match => match[0].length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}json\n${text}\n${fence}`;
}
function submissionBody(s, adminId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId || '')) throw new Error('Invalid admin ID');
  return `## Hồ sơ Studio\n\n${codeBlock({studio_name:s.studio_name, titolo:s.titolo, url:s.url, img:s.img, desc:s.desc, categoria:s.categoria, submission_id:s.id})}\n\n## Quản trị\n\n${codeBlock({admin_id:adminId, action:'Tạo PR', status:'Chờ duyệt'})}\n\nPR này cần được kiểm tra quyền phân phối, nội dung, tính an toàn và mô tả trước khi merge. Chỉ merge mới xuất bản game. Thông tin này công khai trên GitHub.`;
}
function decisionBody(id, adminId, action, note) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId || '')) throw new Error('Invalid admin ID');
  const marker = `<!-- game9k-decision:${id}:${action}:${adminId} -->`;
  return `${marker}\n## Quyết định của admin Game9K\n\n${codeBlock({admin_id:adminId, decision:action === 'merge' ? 'Đồng ý merge' : 'Từ chối PR', note:note || ''})}\n\nTrạng thái PR trên GitHub là nguồn xác nhận kết quả.`;
}
// Verify exact generated content at immutable refs; this relies on GitHub's
// compare response, and is not an independent full-tree or mode verification.
async function verifySubmissionBranchContent(submission, changes, baseHtml, baseTranslations, headSha, token) {
  validateSubmission(submission);
  const expectedPaths = new Set(['index.html','data/descriptions-vi.json']);
  if (changes?.status !== 'ahead' || changes.total_commits !== 1 || !Array.isArray(changes.files) || changes.files.length !== expectedPaths.size || changes.files.some(file => !expectedPaths.delete(file?.filename) || file.status !== 'modified' || file.previous_filename) || expectedPaths.size) throw new Error('Unexpected submission branch changes; manual review required');
  let originalTranslations;
  try { originalTranslations = JSON.parse(baseTranslations); } catch { throw new Error('Invalid base translations'); }
  if (!originalTranslations || typeof originalTranslations !== 'object' || Array.isArray(originalTranslations) || Object.hasOwn(originalTranslations, submission.url)) throw new Error('Invalid or duplicate base translation');
  originalTranslations[submission.url] = {source:submission.desc.trim(), vi:submission.desc.trim()};
  const expectedHtml = addSubmissionToCatalog(baseHtml, submission);
  const expectedTranslations = JSON.stringify(originalTranslations,null,2)+'\n';
  const [branchHtml, branchTranslations] = await Promise.all([
    content('index.html', headSha, token), content('data/descriptions-vi.json', headSha, token)
  ]);
  if (branchHtml !== expectedHtml || branchTranslations !== expectedTranslations) throw new Error('Submission branch content changed; manual review required');
  const game = extractGames(branchHtml).find(g => g.id === `studio-${submission.id.toLowerCase()}`);
  if (!game || game.titolo !== submission.titolo.trim() || game.url !== submission.url || game.img !== submission.img || game.desc !== submission.desc.trim() || game.categoria !== submission.categoria) throw new Error('Existing submission branch does not match; manual review required');
  let translations;
  try { translations = JSON.parse(branchTranslations); } catch { throw new Error('Invalid branch translations'); }
  const entry = translations && Object.hasOwn(translations, submission.url) ? translations[submission.url] : null;
  if (!entry || entry.source !== submission.desc.trim() || entry.vi !== submission.desc.trim()) throw new Error('Existing Vietnamese description does not match; manual review required');
  return {baseFiles:{'index.html':baseHtml,'data/descriptions-vi.json':baseTranslations},headFiles:{'index.html':branchHtml,'data/descriptions-vi.json':branchTranslations}};
}
// These rereads narrow, but cannot eliminate, races with GitHub ref updates.
// They neither lock refs nor fence the GitHub PR creation operation.
async function requireStableSubmissionRefs(branch, headSha, mainSha, token) {
  const [head, main] = await Promise.all([
    api(`${base}/git/ref/heads/${branch}`, token), api(`${base}/git/ref/heads/main`, token)
  ]);
  if (head?.object?.sha !== headSha) throw new Error('Submission branch changed; manual review required');
  if (main?.object?.sha !== mainSha) throw new Error('Main changed; review category again');
}
async function createSubmissionPR(submission, config, adminId) {
  const body = submissionBody(submission, adminId);
  validateSubmission(submission);
  const expectedPrUrl = submission.status === 'pr_open' ? submission.pr_url : null;
  if (submission.status === 'pr_open' && !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(expectedPrUrl || '')) throw new Error('Invalid existing submission PR');
  const token = await installationToken(config);
  const branch = `studio/submission-${submission.id.toLowerCase()}`;
  let branchExists = false;
  try { await api(`${base}/git/ref/heads/${branch}`, token); branchExists = true; }
  catch (e) { if (e.status !== 404) throw e; }
  if (!branchExists && expectedPrUrl) throw new Error('Existing PR branch unavailable; manual review required');
  if (!branchExists) {
    const ref = await api(`${base}/git/ref/heads/main`, token);
    if (!/^[0-9a-f]{40}$/i.test(ref?.object?.sha || '')) throw new Error('Invalid main branch head');
    const commit = await api(`${base}/git/commits/${ref.object.sha}`, token);
    const [html, translationsText, categoriesText, categoryLabels] = await Promise.all([content('index.html', ref.object.sha, token), content('data/descriptions-vi.json', ref.object.sha, token), content('data/categories.json', ref.object.sha, token), content('data/translations.json', ref.object.sha, token)]);
    categoryFromSnapshot(categoriesText, submission.categoria);
    assertMatchingPublishedCategoryLabels(categoriesText, categoryLabels, categoriesText, categoryLabels, submission.categoria);
    const newHtml = addSubmissionToCatalog(html, submission);
    const translations = JSON.parse(translationsText);
    if (Object.prototype.hasOwnProperty.call(translations, submission.url)) throw new Error('Translation entry already exists');
    translations[submission.url] = { source: submission.desc.trim(), vi: submission.desc.trim() };
    const tree = await api(`${base}/git/trees`, token, 'POST', {base_tree:commit.tree.sha,tree:[
      {path:'index.html',mode:'100644',type:'blob',content:newHtml},
      {path:'data/descriptions-vi.json',mode:'100644',type:'blob',content:JSON.stringify(translations,null,2)+'\n'}
    ]});
    const created = await api(`${base}/git/commits`, token, 'POST', {message:`Add studio game ${submission.id}`,tree:tree.sha,parents:[ref.object.sha]});
    try { await api(`${base}/git/refs`, token, 'POST', {ref:`refs/heads/${branch}`,sha:created.sha}); }
    catch (e) { if (e.status !== 422) throw e; }
  }
  // Validate both catalog and Vietnamese description at the same immutable
  // head. The deterministic branch may have survived an earlier attempt.
  const ref = await api(`${base}/git/ref/heads/${branch}`, token);
  const headSha = ref?.object?.sha;
  if (!/^[0-9a-f]{40}$/i.test(headSha || '')) throw new Error('Invalid submission branch head');
  // A generated Studio branch must contain exactly one generated commit on
  // an ancestor of current main. Inspect immutable refs, not moving branch names.
  const headCommit = await api(`${base}/git/commits/${headSha}`, token);
  const parentSha = Array.isArray(headCommit?.parents) && headCommit.parents.length === 1 ? headCommit.parents[0]?.sha : null;
  if (headCommit?.sha !== headSha || !/^[0-9a-f]{40}$/i.test(parentSha || '')) throw new Error('Submission branch history requires manual review');
  const mainRef = await api(`${base}/git/ref/heads/main`, token);
  const mainSha = mainRef?.object?.sha;
  if (!/^[0-9a-f]{40}$/i.test(mainSha || '')) throw new Error('Invalid main branch head');
  const [ancestor, changes, baseHtml, baseTranslations, baseCategories, mainCategories, baseCategoryLabels, mainCategoryLabels] = await Promise.all([
    api(`${base}/compare/${parentSha}...${mainSha}`, token),
    api(`${base}/compare/${parentSha}...${headSha}`, token),
    content('index.html', parentSha, token), content('data/descriptions-vi.json', parentSha, token),
    content('data/categories.json', parentSha, token), content('data/categories.json', mainSha, token),
    content('data/translations.json', parentSha, token), content('data/translations.json', mainSha, token)
  ]);
  if (!['ahead','identical'].includes(ancestor?.status)) throw new Error('Submission branch base is not an ancestor of main');
  // This is a bounded consistency check, not an atomic fence on main: the
  // category can still change after these reads and before PR merge.
  assertMatchingPublishedCategory(baseCategories, mainCategories, submission.categoria);
  assertMatchingPublishedCategoryLabels(baseCategories, baseCategoryLabels, mainCategories, mainCategoryLabels, submission.categoria);
  const verifiedFiles = await verifySubmissionBranchContent(submission, changes, baseHtml, baseTranslations, headSha, token);
  // A compare response can be incomplete or inconsistent. Before finding or
  // creating a PR, independently compare complete recursive tree entries,
  // modes and the exact Git blob IDs for the two expected files. GitHub's
  // authenticated tree API remains trusted; this is not a main/branch lock.
  if (!/^[0-9a-f]{40}$/i.test(headCommit.tree?.sha || '')) throw new Error('Submission branch history requires manual review');
  const parentCommit = await api(`${base}/git/commits/${parentSha}`, token);
  if (parentCommit?.sha !== parentSha || !/^[0-9a-f]{40}$/i.test(parentCommit.tree?.sha || '')) throw new Error('Submission branch history requires manual review');
  const [baseTree, headTree] = await Promise.all([readRecursiveTree(parentCommit.tree.sha, token), readRecursiveTree(headCommit.tree.sha, token)]);
  verifyStudioMergeTrees({baseTree, headTree, baseTreeSha:parentCommit.tree.sha, headTreeSha:headCommit.tree.sha, ...verifiedFiles});
  await requireStableSubmissionRefs(branch, headSha, mainSha, token);
  const find = async () => (await api(`${base}/pulls?state=all&head=${OWNER}:${encodeURIComponent(branch)}&base=main&per_page=100`, token));
  let pulls = await find();
  if (!pulls.length && expectedPrUrl) throw new Error('Existing submission PR unavailable; manual review required');
  if (!pulls.length) {
    await requireStableSubmissionRefs(branch, headSha, mainSha, token);
    try { pulls = [await api(`${base}/pulls`,token,'POST',{title:`Game submission ${submission.id}`,head:branch,base:'main',body})]; }
    catch (e) { if (e.status !== 422) throw e; pulls = await find(); }
  }
  if (pulls.length !== 1 || !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(pulls[0].html_url)) throw new Error('Could not identify the submission PR');
  const pr = pulls[0];
  if (expectedPrUrl && (pr.html_url !== expectedPrUrl || pr.state !== 'open' || pr.merged_at)) throw new Error('Existing PR changed; synchronize status manually');
  if (pr.base?.repo?.full_name !== `${OWNER}/${REPO}` || pr.base?.ref !== 'main' || pr.head?.repo?.full_name !== `${OWNER}/${REPO}` || pr.head?.ref !== branch || pr.head?.sha !== headSha) throw new Error('PR head or repository does not match; manual review required');
  // The original PR may have been created by another verified admin. Recover
  // that recorded ID from the exact canonical body, never substitute this caller.
  const pattern = /"admin_id": "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/ig;
  const bodyMatches = typeof pr.body === 'string' && pr.body.length <= 65536 && [...pr.body.matchAll(pattern)].some(match => pr.body === submissionBody(submission, match[1]));
  if (!bodyMatches) throw new Error('Existing PR body does not match submission; manual review required');
  if (pr.state !== 'open' && !pr.merged_at) throw new Error('Submission PR was closed without merging; manual review required');
  await requireStableSubmissionRefs(branch, headSha, mainSha, token);
  return pr.html_url;
}
module.exports = { configFromEnv, appJwt, createSubmissionPR, submissionBody, decisionBody };

// Malformed or contradictory GitHub state is inconclusive, never a decision.
function managedPRStatus(pr) {
  if (!pr || !['open','closed'].includes(pr.state) || !Object.hasOwn(pr,'merged_at')) throw new Error('Invalid PR state');
  if (pr.merged_at === null) return pr.state === 'open' ? 'pr_open' : 'pr_closed';
  if (pr.state !== 'closed' || typeof pr.merged_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(pr.merged_at) || (!Number.isFinite(Date.parse(pr.merged_at)) || new Date(pr.merged_at).toISOString() !== pr.merged_at.replace('Z','.000Z'))) throw new Error('Invalid PR state');
  return 'pr_merged';
}
// Recheck the submitted game and category against the branch parent and observed main.
// GitHub tree responses are trusted; this cannot reserve main or authorize a merge.
async function checkCategoryBeforeMerge(submission, headSha, token) {
  const head = await api(`${base}/git/commits/${headSha}`, token);
  const parent = Array.isArray(head?.parents) && head.parents.length === 1 ? head.parents[0]?.sha : null;
  if (head?.sha !== headSha || !/^[0-9a-f]{40}$/i.test(parent || '') || !/^[0-9a-f]{40}$/i.test(head.tree?.sha || '')) throw new Error('Submission branch history requires manual review');
  const parentCommit = await api(`${base}/git/commits/${parent}`, token);
  if (parentCommit?.sha !== parent || !/^[0-9a-f]{40}$/i.test(parentCommit.tree?.sha || '')) throw new Error('Submission branch history requires manual review');
  const mainRef = await api(`${base}/git/ref/heads/main`, token), mainSha = mainRef?.object?.sha;
  if (!/^[0-9a-f]{40}$/i.test(mainSha || '')) throw new Error('Invalid main branch head');
  const [ancestor, changes, baseHtml, baseTranslations, baseCategories, mainCategories, baseLabels, mainLabels] = await Promise.all([
    api(`${base}/compare/${parent}...${mainSha}`, token), api(`${base}/compare/${parent}...${headSha}`, token),
    content('index.html', parent, token), content('data/descriptions-vi.json', parent, token),
    content('data/categories.json', parent, token), content('data/categories.json', mainSha, token),
    content('data/translations.json', parent, token), content('data/translations.json', mainSha, token)
  ]);
  if (!['ahead','identical'].includes(ancestor?.status)) throw new Error('Submission branch base is not an ancestor of main');
  assertMatchingPublishedCategory(baseCategories, mainCategories, submission.categoria);
  assertMatchingPublishedCategoryLabels(baseCategories, baseLabels, mainCategories, mainLabels, submission.categoria);
  const verifiedFiles = await verifySubmissionBranchContent(submission, changes, baseHtml, baseTranslations, headSha, token);
  const [baseTree, headTree] = await Promise.all([readRecursiveTree(parentCommit.tree.sha, token), readRecursiveTree(head.tree.sha, token)]);
  verifyStudioMergeTrees({baseTree, headTree, baseTreeSha:parentCommit.tree.sha, headTreeSha:head.tree.sha, ...verifiedFiles});
  const current = await api(`${base}/git/ref/heads/main`, token);
  if (current?.object?.sha !== mainSha) throw new Error('Main changed; review category again');
}
// Restrict management to the exact PR and branch generated for this submission.
async function manageSubmissionPR(submission, config, action, expectedSha, adminId, note) {
  const id = submission?.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')) throw new Error('Invalid submission ID');
  const match = /^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/([1-9]\d*)$/.exec(submission.pr_url || '');
  if (!match || !['sync','merge','close'].includes(action)) throw new Error('Invalid PR or action');
  const token = await installationToken(config), number = match[1];
  const get = async () => {
    const pr = await api(`${base}/pulls/${number}`,token);
    if (pr.html_url !== submission.pr_url || pr.base?.repo?.full_name !== `${OWNER}/${REPO}` || pr.base?.ref !== 'main' || pr.head?.repo?.full_name !== `${OWNER}/${REPO}` || pr.head?.ref !== `studio/submission-${id.toLowerCase()}` || !/^[0-9a-f]{40}$/i.test(pr.head?.sha || '')) throw new Error('PR does not match this submission');
    managedPRStatus(pr);
    return pr;
  };
  let pr = await get();
  // Never convert a closed PR into a merge, or a merged PR into a rejection.
  if (action !== 'sync' && pr.state === 'open') {
    if (action === 'merge') {
      if (!/^[0-9a-f]{40}$/i.test(expectedSha || '') || pr.head.sha !== expectedSha) throw new Error('PR head changed; review it again');
      await checkCategoryBeforeMerge(submission, expectedSha, token);
      pr = await get();
      if (pr.state !== 'open' || pr.head.sha !== expectedSha) throw new Error('PR changed; review it again');
      const result = await api(`${base}/pulls/${number}/merge`,token,'PUT',{sha:expectedSha,merge_method:'merge'});
      if (result?.merged !== true) throw new Error('GitHub did not merge PR');
    } else {
      await api(`${base}/pulls/${number}`,token,'PATCH',{state:'closed'});
    }
    pr = await get();
  }
  const status = managedPRStatus(pr);
  let commentFailed = false;
  if ((action === 'merge' && status === 'pr_merged') || (action === 'close' && status === 'pr_closed')) {
    try {
    const comment = decisionBody(id, adminId, action, note);
    const marker = comment.split('\n')[0];
    // GitHub has no idempotency key for comments. Check existing bot comments so normal retries do not duplicate them.
    let found = 0;
    for (let page=1; page<=10; page++) {
      const comments = await api(`${base}/issues/${number}/comments?per_page=100&page=${page}`,token);
      if (!Array.isArray(comments)) throw new Error('Invalid PR comments');
      for (const existing of comments) {
        if (existing?.user?.login !== 'game9k-pr[bot]' || typeof existing.body !== 'string' || !existing.body.startsWith(marker + '\n')) continue;
        // A marker alone is not proof the new note was published. Do not
        // silently accept or overwrite a conflicting historical decision.
        if (existing.body !== comment || ++found > 1) throw new Error('Conflicting decision comment; manual review required');
      }
      if (comments.length < 100) break;
      if (page === 10) throw new Error('Too many PR comments; manual review required');
    }
    if (!found) await api(`${base}/issues/${number}/comments`,token,'POST',{body:comment});
    } catch (error) {
      // GitHub may already have merged or closed the PR. Still persist the
      // decision in Supabase, but explicitly tell the admin to repair the comment.
      console.error('Could not record GitHub decision comment:', error.message);
      commentFailed = true;
    }
  }
  return {status, sha:pr.head.sha, url:pr.html_url, commentFailed, mergeCommitSha:status === 'pr_merged' ? pr.merge_commit_sha : null};
}
module.exports.manageSubmissionPR = manageSubmissionPR;

// GitHub reports "ahead" when the deployed commit descends from the merge.
async function compareCommits(config, mergeSha, deployedSha) {
  if (!/^[0-9a-f]{40}$/i.test(mergeSha || '') || !/^[0-9a-f]{40}$/i.test(deployedSha || '')) throw new Error('Invalid commit');
  const token = await installationToken(config);
  const result = await api(`${base}/compare/${mergeSha}...${deployedSha}`, token);
  return result.status;
}
module.exports.compareCommits = compareCommits;

// Discover a single generated PR for the known submission branch. No result,
// ambiguous history or unexpected repository/branch is treated as an error.
// The caller must additionally compare the URL to the stored submission.
async function findSubmissionPR(id, config) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')) throw new Error('Invalid submission ID');
  const branch=`studio/submission-${id.toLowerCase()}`, token=await installationToken(config);
  const pulls=await api(`${base}/pulls?state=all&head=${OWNER}:${encodeURIComponent(branch)}&base=main&per_page=2`,token);
  if (!Array.isArray(pulls) || pulls.length!==1) throw new Error('Submission PR unavailable or ambiguous');
  const pr=pulls[0];
  if (!/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(pr?.html_url || '') || pr?.base?.repo?.full_name!==`${OWNER}/${REPO}` || pr?.base?.ref!=='main' || pr?.head?.repo?.full_name!==`${OWNER}/${REPO}` || pr?.head?.ref!==branch) throw new Error('PR does not match submission');
  return pr.html_url;
}
module.exports.findSubmissionPR = findSubmissionPR;
