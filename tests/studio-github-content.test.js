'use strict';
// No network: only synthetic GitHub Contents responses and bytes.
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {decodeStudioGitHubContent:decode}=require('../lib/studio-github-content');
const blob=bytes=>crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const object=bytes=>({encoding:'base64',content:bytes.toString('base64'),size:bytes.length,sha:blob(bytes)});
const response=(obj,headers={})=>new Response(JSON.stringify(obj),{status:200,headers});
test('accepts bounded canonical UTF-8 content with GitHub line wrapping and verifies blob bytes',async()=>{
 for(const text of ['', 'Mô tả 😀\nGame', '\ufeff{\"example\":true}', 'x'.repeat(1024*1024)]){const bytes=Buffer.from(text),data=object(bytes);data.content=data.content.replace(/.{60}/g,'$&\n');assert.equal(await decode(response(data)),text)}
});
test('rejects malformed metadata, noncanonical base64, oversized bytes and invalid content',async()=>{
 const valid=object(Buffer.from('A'));
 for(const data of [null,[],{}, {...valid,encoding:'none'}, {...valid,content:null}, {...valid,size:null},{...valid,size:-1},{...valid,size:2},{...valid,size:1024*1024+1},{...valid,sha:'bad'}, {...valid,sha:'0'.repeat(40)}, {...valid,content:'QQ=='+'$'}, {...valid,content:'QR=='},{...valid,content:'QQ'}, {...valid,content:'Q Q=='}, object(Buffer.from([0xff])),object(Buffer.from([0])),object(Buffer.alloc(1024*1024+1,65))])await assert.rejects(decode(response(data)),/Invalid GitHub file content/);
 for(const r of [new Response(null,{status:200}),new Response('{bad',{status:200}),new Response(Buffer.from([0xff]),{status:200}),response(valid,{'content-length':'invalid'}),response(valid,{'content-length':String(2*1024*1024+1)})])await assert.rejects(decode(r),/Invalid GitHub file content/);
 await assert.rejects(decode(new Response('{}',{status:404})),e=>e.status===404&&/404/.test(e.message));
});
test('limits streaming bytes even when content-length is missing or incorrect',async()=>{
 for(const headers of [{},{'content-length':'5'}]){let cancelled=false;const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(2*1024*1024+1))},cancel(){cancelled=true}});await assert.rejects(decode(new Response(stream,{status:200,headers})),/Invalid GitHub file content/);assert.equal(cancelled,true)}
});
