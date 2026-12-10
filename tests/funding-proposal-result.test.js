'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{isProposalId}=require('../lib/funding-proposal-result');
test('proposal submit success requires a canonical UUID-shaped string',()=>{
 for(const value of ['33333333-3333-4333-8333-333333333333','ABCDEF01-1234-5678-9ABC-DEF012345678','00000000-0000-0000-0000-000000000000'])assert.equal(isProposalId(value),true);
 for(const value of [null,undefined,{},[],1,'',' ','not-an-id',' 33333333-3333-4333-8333-333333333333','33333333-3333-4333-8333-333333333333 ','33333333333343338333333333333333','33333333-3333-4333-8333-33333333333g'])assert.equal(isProposalId(value),false);
});
