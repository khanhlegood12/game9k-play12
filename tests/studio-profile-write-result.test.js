'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {isConfirmedStudioProfileWrite:valid}=require('../lib/studio-profile-write-result');
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const save='game9k_save_studio_profile',submit='game9k_submit_studio_profile',review='game9k_review_studio_profile';
test('profile writes require an exact SDK envelope and expected RPC result',()=>{
 const envelope=data=>({status:200,error:null,data});
 assert.equal(valid(save,envelope(id)),true);assert.equal(valid(save,envelope(id.toUpperCase()),id),true);assert.equal(valid(save,envelope(other),id),false);
 for(const data of [null,undefined,'',{},true,42,'not-a-uuid'])assert.equal(valid(save,envelope(data)),false);
 for(const name of [submit,review]){assert.equal(valid(name,{status:204,error:null,data:null}),true);assert.equal(valid(name,envelope(null)),true);for(const data of [undefined,{},true,id])assert.equal(valid(name,envelope(data)),false)}
 for(const result of [null,{}, {status:200,data:id}, {status:500,error:null,data:id},{status:0,error:null,data:id},{status:'200',error:null,data:id},{status:200,error:{},data:id}])assert.equal(valid(save,result),false);
 assert.equal(valid('unknown',envelope(null)),false);assert.equal(valid(save,{get data(){throw Error('private')},status:200,error:null}),false);
});
test('installed Supabase client preserves UUID and void RPC response shapes with intercepted fetch',async()=>{
 const {createClient}=require('@supabase/supabase-js');
 for(const [status,body,name] of [[200,JSON.stringify(id),save],[204,null,submit],[200,'null',review]]){
  const calls=[];const client=createClient('https://project.invalid','fictional',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async (url,opts)=>{calls.push({url:String(url),opts});return new Response(body,{status,headers:{'content-type':'application/json'}})}}});
  const result=await client.rpc(name,{});assert.equal(valid(name,result),true,JSON.stringify(result));assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/rest/v1/rpc/'+name));
 }
});
