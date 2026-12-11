'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {accountDisplayName,accountDisplayEmail,accountCreatedAt}=require('../lib/account-profile-display');
test('display name reads only bounded session metadata',()=>{
 assert.equal(accountDisplayName({user_metadata:{full_name:'  Example  ',name:'Other'}}),'Example');
 assert.equal(accountDisplayName({user_metadata:{full_name:'  ',name:' Name '}}),'Name');
 assert.equal(accountDisplayName({user_metadata:{full_name:'x'.repeat(201),name:{}}}),null);
 assert.equal(accountDisplayName(null),null);
});
test('account overview is restricted to account mode and does not claim notifications are empty',()=>{
 const fs=require('node:fs');
 const client=fs.readFileSync('app/components/studio-client.js','utf8');
 const panel=fs.readFileSync('app/components/account-profile-summary.js','utf8');
 assert.match(client,/mode === 'account' && user && <AccountProfileSummary/);
 assert.match(client,/accountDisplayEmail\(user\)/);assert.doesNotMatch(client,/<bdi>\{user\.email\}<\/bdi>/);
 assert.match(require('../data/account-profile-summary.json').en.unavailable,/Notifications are not available yet/);
 assert.doesNotMatch(panel,/No notifications yet|Chưa có thông báo/);
 assert.match(panel,/<time dateTime=\{created.dateTime\}>\{created.display\} <bdi dir="ltr">UTC<\/bdi><\/time>/);
});

test('account summary copy covers supported languages and all fields',()=>{
 const copy=require('../data/account-profile-summary.json'), languages=require('../data/account-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());
 for(const entry of Object.values(copy))for(const field of ['title','name','email','created','missing','hint','notifications','unavailable','studioTitle','studioHint','studioLink'])assert.ok(typeof entry[field]==='string'&&entry[field].trim());
});

test('profile display rejects hidden controls and oversized fields without altering multilingual names',()=>{
 for(const c of ['\u0000','\n','\u061c','\u202e','\u2067','\u2028']){
  assert.equal(accountDisplayName({user_metadata:{full_name:`Spoof${c}name`,name:'Fallback'}}),'Fallback');
  assert.equal(accountDisplayEmail({email:`first${c}@example.invalid`}),null);
 }
 assert.equal(accountDisplayName({user_metadata:{name:'  Nguyễn Văn An  '}}),'Nguyễn Văn An');
 assert.equal(accountDisplayName({user_metadata:{name:'مرحبا'}}),'مرحبا');
 assert.equal(accountDisplayEmail({email:'  user@example.invalid  '}),'user@example.invalid');
 assert.equal(accountDisplayEmail({email:'x'.repeat(321)}),null);assert.equal(accountDisplayEmail({email:'   '}),null);assert.equal(accountDisplayEmail(null),null);
});

test('account creation time comes from session and rejects malformed dates',()=>{
 const created_at='2026-01-01T00:00:00Z';assert.deepEqual(accountCreatedAt({created_at},'en'),{display:new Intl.DateTimeFormat('en',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(created_at)),dateTime:created_at});
 assert.equal(accountCreatedAt({created_at:'2026-01-01T00:30:00+07:00'},'en').display,accountCreatedAt({created_at:'2025-12-31T17:30:00Z'},'en').display);
 for(const invalid of [null,undefined,'2026-02-30T00:00:00Z','2026-01-01','invalid'])assert.equal(accountCreatedAt({created_at:invalid},'en'),null);
 assert.equal(accountCreatedAt(null,'en'),null);assert.equal(accountCreatedAt({created_at},'not_a_locale'),null);
});
test('account date formats correctly for all locales and rejects ambiguous or normalized timestamps',()=>{
 const translations=require('../data/account-profile-summary.json');
 const first='2024-02-29T23:59:59.123456+07:00',same='2024-02-29T16:59:59.123456Z';
 for(const lang of Object.keys(translations)){
  assert.ok(accountCreatedAt({created_at:first},lang),lang);
  assert.equal(accountCreatedAt({created_at:first},lang).display,accountCreatedAt({created_at:same},lang).display,lang);
 }
 for(const date of ['2023-02-29T12:00:00Z','2026-04-31T00:00:00Z','2026-01-01T24:00:00Z','2026-01-01T00:00:00-00:00','2026-01-01T00:00:00','0000-01-01T00:00:00Z']){
  assert.equal(accountCreatedAt({created_at:date},'en'),null,date);
 }
 assert.equal(accountCreatedAt({user_metadata:{created_at:'2026-01-01T00:00:00Z'}},'en'),null);
});

test('account date exposes a canonical machine-readable offset without losing microseconds',()=>{
 for(const [raw,expected] of [
  ['2026-01-01 12:00:00.123456+07','2026-01-01T12:00:00.123456+07:00'],
  ['2026-01-01T12:00:00.123456+0700','2026-01-01T12:00:00.123456+07:00'],
  ['2026-01-01T12:00:00z','2026-01-01T12:00:00Z']
 ])assert.equal(accountCreatedAt({created_at:raw},'en').dateTime,expected);
});

test('invisible-only profile fields fall back without rejecting meaningful joiners',()=>{
 for(const invisible of ['\u200b','\u200d','\u2060','\u0301','\ufe0f',' \u200b\u0301 ']){
  assert.equal(accountDisplayName({user_metadata:{name:invisible}}),null);
  assert.equal(accountDisplayEmail({email:invisible}),null);
 }
 assert.equal(accountDisplayName({user_metadata:{name:'خانواده\u200cها'}}),'خانواده\u200cها');
 assert.equal(accountDisplayName({user_metadata:{name:'👩\u200d💻'}}),'👩\u200d💻');
 assert.equal(accountDisplayName({user_metadata:{full_name:'\u200b',name:'Dự phòng'}}),'Dự phòng');
});
test('creation timestamp is captured once for display and machine-readable value',()=>{
 let reads=0;const user={get created_at(){reads++;return reads===1?'2026-01-01 12:00:00.123456+07':'invalid'}};
 const created=accountCreatedAt(user,'en');assert.equal(reads,1);assert.equal(created.dateTime,'2026-01-01T12:00:00.123456+07:00');assert.ok(created.display);
});

test('sign-out uncertainty copy is available in every account language',()=>{
 const copy=require('../data/account-signout-uncertain.json'),languages=require('../data/account-translations.json');
 const pending=require('../data/account-signout-pending.json');assert.deepEqual(Object.keys(pending).sort(),Object.keys(languages).sort());for(const value of Object.values(pending))assert.ok(typeof value==='string'&&value.trim());
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());
 for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.trim());
});
