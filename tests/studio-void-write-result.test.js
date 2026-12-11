'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {isExpectedVoidWrite:valid}=require('../lib/studio-void-write-result');
test('void write envelope must include null data and error and a successful numeric status',()=>{
 for(const status of [200,201,204,299])assert.equal(valid({data:null,error:null,status}),true);
 for(const value of [null,undefined,{},[],{data:null,error:null},{data:null,error:null,status:400},{data:null,error:null,status:0},{data:null,error:null,status:'200'},{data:null,status:200},{error:null,status:200},{data:true,error:null,status:200},{data:null,error:{message:'x'},status:200},{get data(){throw Error('unavailable')},error:null,status:200}])assert.equal(valid(value),false);
});
test('installed SDK exposes void RPC HTTP responses as a null-data envelope',async()=>{
 const {createClient}=require('@supabase/supabase-js');
 for(const [status,body] of [[200,'null'],[204,null]]){
  const client=createClient('https://project.invalid','fictional',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async()=>new Response(body,{status,headers:{'content-type':'application/json'}})}});
  const result=await client.rpc('fictional_void_write',{});assert.equal(valid(result),true,JSON.stringify(result));
 }
});
