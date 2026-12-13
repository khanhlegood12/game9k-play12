'use strict';
// Decode a GitHub contents API response under explicit resource limits. This
// verifies the advertised Git blob hash, not the commit/tree/path provenance;
// callers must use trusted API transport and immutable refs independently.
const crypto=require('node:crypto');
const {TextDecoder}=require('node:util');
const MAX_FILE=1024*1024,MAX_RESPONSE=2*1024*1024;
const fail=()=>{throw Error('Invalid GitHub file content')};
async function decodeStudioGitHubContent(response){
 if(!response?.ok){const e=new Error(`GitHub request failed (${response?.status})`);e.status=response?.status;throw e}
 if(!response.body)fail();const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_RESPONSE)){void response.body.cancel().catch(()=>{});fail()}
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE)fail();chunks.push(value)}}catch(e){void reader.cancel().catch(()=>{});throw e}
 let result;try{result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks.map(x=>Buffer.from(x)),size)))}catch{fail()}
 if(!result||typeof result!=='object'||Array.isArray(result)||result.encoding!=='base64'||typeof result.content!=='string'||!Number.isSafeInteger(result.size)||result.size<0||result.size>MAX_FILE||typeof result.sha!=='string'||!/^[0-9a-f]{40}$/i.test(result.sha))fail();
 const encoded=result.content.replace(/[\r\n]/g,'');
 if(encoded.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)||encoded.length>Math.ceil(MAX_FILE/3)*4)fail();
 const bytes=Buffer.from(encoded,'base64');if(bytes.length!==result.size||bytes.toString('base64')!==encoded)fail();
 const hash=crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');if(hash!==result.sha.toLowerCase())fail();
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail()}
 if(text.includes('\0'))fail();return text;
}
module.exports={decodeStudioGitHubContent};
