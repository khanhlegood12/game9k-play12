'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {accountDisplayName}=require('../lib/account-profile-display');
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
 assert.match(require('../data/account-profile-summary.json').en.unavailable,/Notifications are not available yet/);
 assert.doesNotMatch(panel,/No notifications yet|Chưa có thông báo/);
});

test('account summary copy covers supported languages and all fields',()=>{
 const copy=require('../data/account-profile-summary.json'), languages=require('../data/account-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());
 for(const entry of Object.values(copy))for(const field of ['title','name','email','missing','hint','notifications','unavailable'])assert.ok(typeof entry[field]==='string'&&entry[field].trim());
});
