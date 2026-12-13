'use strict';
const crypto=require('node:crypto');
const baseTreeSha='f'.repeat(40),headTreeSha='d'.repeat(40),blob=text=>crypto.createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');
function tree(sha,html,descriptions){return {sha,truncated:false,tree:[{path:'data',mode:'040000',type:'tree',sha:'9'.repeat(40)},{path:'data/descriptions-vi.json',mode:'100644',type:'blob',sha:blob(descriptions)},{path:'index.html',mode:'100644',type:'blob',sha:blob(html)}]}}
module.exports={baseTreeSha,headTreeSha,tree};
