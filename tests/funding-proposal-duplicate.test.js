'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {hasKnownActiveVersion:known}=require('../lib/funding-proposal-duplicate');
const rows=[{studio_user_id:'u',submission_id:'g',version:'V1',status:'pending'},{studio_user_id:'u',submission_id:'g',version:'v2',status:'approved'},{studio_user_id:'u',submission_id:'g',version:'v3',status:'rejected'},{studio_user_id:'other',submission_id:'g',version:'v4',status:'pending'}];
test('known exact active versions are advisory and scoped to owner and game',()=>{
 assert.equal(known(rows,'u','g',' V1 '),true);assert.equal(known(rows,'u','g','v2'),true);
 for(const value of ['v1','v3','v4','\tV1\t','','  '])assert.equal(known(rows,'u','g',value),false);
 assert.equal(known(rows,'u','other','V1'),false);assert.equal(known(rows,'other','g','V1'),false);assert.equal(known(null,'u','g','V1'),false);assert.equal(known(rows,null,'g','V1'),false);
});

test('latest exact-match count includes rejected proposals but is scoped to owner and game',()=>{const {countMatchingVersions:count}=require('../lib/funding-proposal-duplicate');const data=[...rows,{studio_user_id:'u',submission_id:'g',version:'V1',status:'rejected'}];assert.equal(count(data,'u','g',' V1 '),2);assert.equal(count(data,'u','g','v3'),1);assert.equal(count(data,'u','g','v1'),0);assert.equal(count(data,'u','g','\tV1\t'),0);assert.equal(count(data,'u','other','V1'),0);assert.equal(count(data,'other','g','V1'),0);assert.equal(count(null,'u','g','V1'),0)});
