'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),read=require('../lib/gamehub-read-actions-draft');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',game='33333333-3333-4333-8333-333333333333',rev='44444444-4444-4444-8444-444444444444';
function setup(data){let current={verified:true,userId:user,revision:1},reply=()=>Promise.resolve({data}),stops=0;const listeners=new Set(),calls=[],c=new AbortController(),context={getContext:()=>current,subscribe:fn=>{listeners.add(fn);return()=>{listeners.delete(fn);stops++}}},client={rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});return reply()}})};return {deps:{client,context,signal:c.signal},calls,c,reply:fn=>reply=fn,change:x=>{current=x;for(const f of [...listeners])f()},stops:()=>stops}}
const pub={username:'test-user',name:'Example',bio:'Example bio',role:'parent',member_month:'2026-12'},row={name:'Sample',username:null,rating:5,content:'Good',date:'2026-12-05'};
test('public profiles and reviews expose only strictly validated fields',async()=>{
 let h=setup(pub),r=await read.publicProfile(h.deps,'test-user');assert.deepEqual(r,{status:'ok',value:{username:'test-user',name:'Example',bio:'Example bio',role:'parent',memberMonth:'2026-12'}});assert.equal(h.calls[0].name,'game9k_hub_public_profile_draft');assert.deepEqual(h.calls[0].args,{p_username:'test-user'});assert.ok(Object.isFrozen(r.value));
 h=setup({reviews:[row],has_more:false});r=await read.publicReviews(h.deps,game);assert.deepEqual(r,{status:'ok',value:{reviews:[row],hasMore:false}});assert.ok(Object.isFrozen(r.value.reviews)&&Object.isFrozen(r.value.reviews[0]));
 h=setup(null);assert.deepEqual(await read.publicProfile(h.deps,'test-user'),{status:'absent'});assert.deepEqual(await read.publicProfile(h.deps,'settings'),{status:'invalid'});
});
test('rejects over-disclosure, invalid dates and malformed or incomplete response shapes',async()=>{
 for(const data of [{...pub,user_id:user},{...pub,member_month:'2026-13'},{...pub,name:'\u00a0'},{...pub,username:'Bad'},[]])assert.deepEqual(await read.publicProfile(setup(data).deps,'test-user'),{status:'unavailable'});
 for(const data of [null,{}, {reviews:[],has_more:true},{reviews:[{...row,user_id:user}],has_more:false},{reviews:[{...row,date:'2026-02-30'}],has_more:false},{reviews:[{...row,content:'\ud800'}],has_more:false},{reviews:Array(21).fill(row),has_more:true}])assert.deepEqual(await read.publicReviews(setup(data).deps,game),{status:'unavailable'});
});
test('own reads capture the verified account, distinguish missing, and reject private extras',async()=>{
 let h=setup({username:'test-user',name:'Example',bio:'',role:'player',public:false,revision:rev});let r=await read.ownProfile(h.deps);assert.deepEqual(r,{status:'ok',value:{username:'test-user',name:'Example',bio:'',role:'player',isPublic:false,revision:rev}});assert.deepEqual(h.calls[0].args,{p_expected_user:user});
 h=setup(null);assert.deepEqual(await read.ownReview(h.deps,game),{status:'absent'});assert.deepEqual(h.calls[0].args,{p_expected_user:user,p_game:game});
 h=setup({rating:5,content:'Fine',revision:rev,email:'do not expose'});assert.deepEqual(await read.ownReview(h.deps,game),{status:'unavailable'});
 h=setup({status:'playing',revision:rev});assert.deepEqual(await read.ownStatus(h.deps,game),{status:'ok',value:{status:'playing',revision:rev}});assert.deepEqual(await read.ownStatus(h.deps,'bad'),{status:'invalid'});
});
test('aborts and identity changes suppress delayed reads even if transport ignores cancellation',async()=>{
 for(const kind of ['auth','abort']){const h=setup(null);let resolve;h.reply(()=>new Promise(r=>resolve=r));const pending=read.ownReview(h.deps,game);await new Promise(r=>setImmediate(r));if(kind==='auth')h.change({verified:true,userId:other,revision:2});else h.c.abort();assert.deepEqual(await pending,{status:'cancelled'});assert.equal(h.calls[0].signal.aborted,true);assert.equal(h.stops(),1);resolve({data:{rating:5,content:'Private',revision:rev}})}
});
test('real Supabase builder sends only the fixed public RPC and game key',async()=>{
 const {createClient}=require('@supabase/supabase-js'),h=setup(null),requests=[];h.deps.client=createClient('https://project.invalid','mock-public',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{requests.push({url:String(url),body:JSON.parse(opts.body)});return Response.json({reviews:[],has_more:false})}}});const r=await read.publicReviews(h.deps,game);assert.equal(r.status,'ok');assert.equal(requests[0].url,'https://project.invalid/rest/v1/rpc/game9k_hub_public_reviews_draft');assert.deepEqual(requests[0].body,{p_game:game});
});
test('public game pages validate cursor, filter, ordering and exact disclosure',async()=>{
 const first='00000000-0000-4000-8000-000000000001',second='00000000-0000-4000-8000-000000000002',third='00000000-0000-4000-8000-000000000003';
 let h=setup({epoch:rev,games:[{game_id:second,status:'playing'},{game_id:third,status:'playing'}],has_more:false});let r=await read.publicGames(h.deps,'test-user',{status:'playing',after:first,epoch:rev});assert.deepEqual(r,{status:'ok',value:{epoch:rev,games:[{gameId:second,status:'playing'},{gameId:third,status:'playing'}],hasMore:false}});assert.deepEqual(h.calls[0].args,{p_username:'test-user',p_status:'playing',p_after:first,p_epoch:rev});assert.ok(Object.isFrozen(r.value.games)&&Object.isFrozen(r.value.games[0]));
 assert.deepEqual(await read.publicGames(setup(null).deps,'test-user'),{status:'absent'});
 for(const opt of [null,[],{bad:1},{after:'bad'},{after:first},{status:'other'}]){h=setup(null);assert.deepEqual(await read.publicGames(h.deps,'test-user',opt),{status:'invalid'});assert.equal(h.calls.length,0)}
 for(const data of [{epoch:rev,games:[],has_more:true},{epoch:rev,games:[{game_id:first,status:'playing'}],has_more:false},{epoch:rev,games:[{game_id:second,status:'played'}],has_more:false},{epoch:rev,games:[{game_id:second,status:'playing',user_id:user}],has_more:false},{epoch:rev,games:[{game_id:third,status:'playing'},{game_id:second,status:'playing'}],has_more:false},{epoch:rev,games:[{game_id:second,status:'playing'},{game_id:second,status:'playing'}],has_more:false},{epoch:rev,games:Array(21).fill({game_id:second,status:'playing'}),has_more:true}])assert.deepEqual(await read.publicGames(setup(data).deps,'test-user',{status:'playing',after:first,epoch:rev}),{status:'unavailable'});
});
test('public review page validates cursor, bounded shape and private author projection',async()=>{
 const cursor='55555555-5555-4555-8555-555555555555',next='66666666-6666-4666-8666-666666666666';
 let h=setup({reviews:Array(20).fill(row),next_after:next});const result=await read.publicReviewPage(h.deps,game,cursor);assert.equal(result.status,'ok');assert.equal(result.value.nextAfter,next);assert.equal(result.value.reviews[0].username,null);assert.ok(Object.isFrozen(result.value.reviews[0]));assert.deepEqual(h.calls[0].args,{p_game:game,p_after:cursor});
 assert.deepEqual(await read.publicReviewPage(setup({reviews:[],next_after:null}).deps,game),{status:'ok',value:{reviews:[],nextAfter:null}});
 for(const data of [null,{reviews:[],next_after:next},{reviews:Array(20).fill(row),next_after:cursor},{reviews:Array(21).fill(row),next_after:next},{reviews:[{...row,user_id:user}],next_after:null},{reviews:[{...row,date:'2026-02-30'}],next_after:null},{reviews:[],next_after:null,other:1}])assert.deepEqual(await read.publicReviewPage(setup(data).deps,game,cursor),{status:'unavailable'});
 h=setup(null);assert.deepEqual(await read.publicReviewPage(h.deps,game,'bad'),{status:'invalid'});assert.equal(h.calls.length,0);
});
test('real Supabase builder sends only game and review-page cursor',async()=>{
 const {createClient}=require('@supabase/supabase-js'),h=setup(null),requests=[];h.deps.client=createClient('https://project.invalid','mock-public',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{requests.push({url:String(url),body:JSON.parse(opts.body)});return Response.json({reviews:[],next_after:null})}}});
 assert.equal((await read.publicReviewPage(h.deps,game)).status,'ok');assert.equal(requests[0].url,'https://project.invalid/rest/v1/rpc/game9k_hub_public_review_page_draft');assert.deepEqual(requests[0].body,{p_game:game,p_after:null});
});
