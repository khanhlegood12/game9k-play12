'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validStudioDirectoryPage:valid}=require('../lib/studio-directory-integrity');
const row={id:'id-1',name:'Studio',description:'',website:null};
test('directory page accepts the public RPC shape and rejects invalid or duplicate rows',()=>{
 assert.equal(valid([]),true);assert.equal(valid([row,{...row,id:'id-2',website:'https://example.invalid'}]),true);
 for(const value of [null,{},[null],[{...row,id:7}],[{...row,id:' '}],[{...row,name:{}}],[{...row,name:''}],[{...row,description:null}],[{...row,website:{}}],[{...row,website:undefined}],[row,row],Array.from({length:9},(_,i)=>({...row,id:String(i)}))])assert.equal(valid(value),false,JSON.stringify(value));
 // Malformed URL strings are still plain data; the link renderer suppresses unsafe URLs.
 assert.equal(valid([{...row,website:'javascript:alert(1)'}]),true);
});
