'use strict';
const {createHash,randomBytes} = require('node:crypto');
const PR = /^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/;
// Versioned transitional response. A digest is NOT a secret: PRs are public and
// their URLs can be guessed. It binds the Edge function's private DB read to the
// PR verified by the server, without placing the raw URL in this response.
function makeReconcileProof(url) {
 if(typeof url!=='string'||!PR.test(url))throw Error('Invalid PR URL');
 const nonce=randomBytes(32).toString('hex');
 return {nonce,digest:createHash('sha256').update(`${nonce}:${url}`,'utf8').digest('hex')};
}
module.exports={makeReconcileProof};
