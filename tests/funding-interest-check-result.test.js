'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {classifyInterestCheck:classify}=require('../lib/funding-interest-check-result');
const id='44444444-4444-4444-8444-444444444444',envelope=data=>({status:200,error:null,data});
test('interest self-check requires a successful bounded UUID read',()=>{
 assert.equal(classify(envelope([])),'absent');assert.equal(classify(envelope([{id}])),'found');assert.equal(classify(envelope([{id:id.toUpperCase()}])),'found');
 for(const value of [null,undefined,{},[],{status:200,data:[]},{status:500,error:null,data:[]},{status:'200',error:null,data:[]},{status:0,error:null,data:[]},{status:200,error:{},data:[]},envelope(null),envelope({}),envelope([null]),envelope([{}]),envelope([{id:''}]),envelope([{id:'existing'}]),envelope([{id},{id}]),{get data(){throw Error('private')},status:200,error:null}])assert.equal(classify(value),'error');
});
test('installed Supabase SDK returns compatible bounded select envelopes using fictional fetch',async()=>{
 const {createClient}=require('@supabase/supabase-js');
 for(const data of [[],[{id}]]){
  let calls=0;
  const client=createClient('https://project.invalid','fictional',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async (url,opts)=>{calls++;const u=new URL(url);assert.equal(u.pathname,'/rest/v1/game9k_funding_interest');assert.equal(u.searchParams.get('select'),'id');assert.equal(u.searchParams.get('limit'),'1');assert.equal(opts.method,'GET');return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}})}}});
  const result=await client.from('game9k_funding_interest').select('id').eq('user_id',id).eq('round_id',id).limit(1);
  assert.equal(classify(result),data.length?'found':'absent');assert.equal(calls,1);
 }
});
