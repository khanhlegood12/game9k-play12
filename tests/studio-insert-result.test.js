'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {isExpectedMinimalInsert:valid}=require('../lib/studio-insert-result');
test('minimal insert requires a successful SDK response with null error and data',()=>{
 for(const status of [200,201,204])assert.equal(valid({data:null,error:null,status}),true);
 for(const result of [undefined,null,[],{},{status:201,data:null},{status:201,error:null},{status:201,error:null,data:{}},{status:400,error:null,data:null},{status:'201',error:null,data:null},{get data(){throw Error('bad')},status:201,error:null}])assert.equal(valid(result),false);
});
test('installed SDK insert sends minimal return and parses fictional 201 or 204',async()=>{
 const {createClient}=require('@supabase/supabase-js');
 for(const status of [201,204]){
  let request;const client=createClient('https://project.invalid','fictional',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async (url,options)=>{request={url:String(url),options};return new Response(null,{status})}}});
  const result=await client.from('fictional').insert({name:'example'});assert.equal(valid(result),true,JSON.stringify(result));assert.equal(request.options.method,'POST');assert.notEqual(new Headers(request.options.headers).get('prefer'),'return=representation');
 }
});
