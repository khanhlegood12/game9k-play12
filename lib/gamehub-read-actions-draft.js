'use strict';
// Unwired and experimental; SQL functions have no production client grants.
// Point-in-time reads only, no cache, realtime delivery or UI authorization.
const {usableSignal,waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME=/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const NAME_BAD=/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
const id=x=>typeof x==='string'&&UUID.test(x),username=x=>typeof x==='string'&&USERNAME.test(x)&&x!=='settings';
const shape=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
function scalar(value,max){
 if(typeof value!=='string'||value.includes('\0'))return false;let n=0;
 for(let i=0;i<value.length;i++,n++){
  const c=value.charCodeAt(i);if(c>=0xd800&&c<=0xdbff){if(i+1>=value.length||value.charCodeAt(i+1)<0xdc00||value.charCodeAt(i+1)>0xdfff)return false;i++}else if(c>=0xdc00&&c<=0xdfff)return false;if(n>=max)return false;
 }return true;
}
const name=x=>scalar(x,80)&&x.trim()!==''&&x===x.trim()&&!NAME_BAD.test(x);
function calendarDay(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000'))return false;const d=new Date(`${s}T00:00:00Z`);return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s}
function month(s){return typeof s==='string'&&/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(s)}
function capture(context){try{const c=context.getContext();return c?.verified===true&&id(c.userId)&&Number.isSafeInteger(c.revision)&&c.revision>=0?{userId:c.userId,revision:c.revision}:null}catch{return null}}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.revision===b.revision;
function parsePublicProfile(x){
 if(!shape(x,'bio,member_month,name,role,username')||!username(x.username)||!name(x.name)||!scalar(x.bio,500)||!['player','parent'].includes(x.role)||!month(x.member_month))throw Error('Invalid profile');
 return Object.freeze({username:x.username,name:x.name,bio:x.bio,role:x.role,memberMonth:x.member_month});
}
function parseOwnProfile(x){
 if(!shape(x,'bio,name,public,revision,role,username')||!username(x.username)||!name(x.name)||!scalar(x.bio,500)||!['player','parent'].includes(x.role)||typeof x.public!=='boolean'||!id(x.revision))throw Error('Invalid profile');
 return Object.freeze({username:x.username,name:x.name,bio:x.bio,role:x.role,isPublic:x.public,revision:x.revision});
}
function parseOwnReview(x){if(!shape(x,'content,rating,revision')||!Number.isInteger(x.rating)||x.rating<1||x.rating>5||!scalar(x.content,2000)||!id(x.revision))throw Error('Invalid review');return Object.freeze({rating:x.rating,content:x.content,revision:x.revision})}
function parseOwnStatus(x){if(!shape(x,'revision,status')||!['played','playing','planned','dropped'].includes(x.status)||!id(x.revision))throw Error('Invalid status');return Object.freeze({status:x.status,revision:x.revision})}
function parseReviews(x){
 if(!shape(x,'has_more,reviews')||typeof x.has_more!=='boolean'||!Array.isArray(x.reviews)||x.reviews.length>20||(x.has_more&&x.reviews.length!==20))throw Error('Invalid reviews');
 const reviews=x.reviews.map(r=>{if(!shape(r,'content,date,name,rating,username')||!name(r.name)||!(r.username===null||username(r.username))||!Number.isInteger(r.rating)||r.rating<1||r.rating>5||!scalar(r.content,2000)||!calendarDay(r.date))throw Error('Invalid reviews');return Object.freeze({name:r.name,username:r.username,rating:r.rating,content:r.content,date:r.date})});
 return Object.freeze({reviews:Object.freeze(reviews),hasMore:x.has_more});
}
// The cursor is a server-provided public boundary; the client cannot prove it
// corresponds to the last row because per-review keys are intentionally hidden.
function parseReviewPage(x,after){
 if(!shape(x,'next_after,reviews')||!Array.isArray(x.reviews)||x.reviews.length>20||!(x.next_after===null||id(x.next_after))||(x.next_after!==null&&(x.reviews.length!==20||x.next_after!==x.next_after.toLowerCase()||(after!==null&&x.next_after<=after))))throw Error('Invalid review page');
 const reviews=x.reviews.map(r=>{if(!shape(r,'content,date,name,rating,username')||!name(r.name)||!(r.username===null||username(r.username))||!Number.isInteger(r.rating)||r.rating<1||r.rating>5||!scalar(r.content,2000)||!calendarDay(r.date))throw Error('Invalid review page');return Object.freeze({name:r.name,username:r.username,rating:r.rating,content:r.content,date:r.date})});
 return Object.freeze({reviews:Object.freeze(reviews),nextAfter:x.next_after});
}
function parsePublicGames(x,status,after,epoch){
 if(!shape(x,'epoch,games,has_more')||!id(x.epoch)||x.epoch!==x.epoch.toLowerCase()||(epoch!==null&&x.epoch!==epoch)||typeof x.has_more!=='boolean'||!Array.isArray(x.games)||x.games.length>20||(x.has_more&&x.games.length!==20))throw Error('Invalid games');
 let last=after?.toLowerCase()||null;
 const games=x.games.map(g=>{
  if(!shape(g,'game_id,status')||!id(g.game_id)||g.game_id!==g.game_id.toLowerCase()||!['played','playing','planned','dropped'].includes(g.status)||(status!==null&&g.status!==status)||(last!==null&&g.game_id<=last))throw Error('Invalid games');
  last=g.game_id;return Object.freeze({gameId:g.game_id,status:g.status});
 });
 return Object.freeze({epoch:x.epoch,games:Object.freeze(games),hasMore:x.has_more});
}
/** Own reads require independently server-verified context and synchronous
 * auth invalidation. Public reads require no identity and expose only the exact
 * supported fields. Caller supplies an abort deadline and must recheck context
 * and authorization immediately before rendering; an old response can arrive
 * after server-side revocation. No read proves the outcome of a pending write.
 */
async function run({client,context,signal}={},method,args,parse,own,allowNull){
 if(!client||typeof client.rpc!=='function'||!usableSignal(signal)||(own&&(!context||typeof context.getContext!=='function'||typeof context.subscribe!=='function')))return {status:'unavailable'};
 const initial=own?capture(context):null;if(own&&!initial)return {status:'unavailable'};
 const c=new AbortController();let off,outer;const current=()=>!c.signal.aborted&&!signal.aborted&&(!own||same(initial,capture(context)));
 try{
  outer=()=>c.abort();signal.addEventListener('abort',outer,{once:true});if(own){off=context.subscribe(()=>c.abort());if(typeof off!=='function')throw Error('Missing subscription')}
  if(!current())return {status:'cancelled'};
  const result=await waitForAbortable(c.signal,()=>{if(!current())throw Error('Context changed');const request=client.rpc(method,own?{p_expected_user:initial.userId,...args}:args);if(!request||typeof request.abortSignal!=='function'||!current())throw Error('Unsupported client');return request.abortSignal(c.signal)});
  if(!current())return {status:'cancelled'};if(result?.error)throw Error('Read unavailable');if(result?.data===null&&allowNull)return {status:'absent'};
  const value=parse(result?.data);if(!current())return {status:'cancelled'};return Object.freeze({status:'ok',value});
 }catch{return {status:current()?'unavailable':'cancelled'}}finally{if(outer)signal.removeEventListener('abort',outer);if(typeof off==='function')try{off()}catch{}}
}
function ownProfile(deps){return run(deps,'game9k_hub_own_profile_draft',{},parseOwnProfile,true,true)}
function ownReview(deps,gameId){return id(gameId)?run(deps,'game9k_hub_own_review_draft',{p_game:gameId},parseOwnReview,true,true):Promise.resolve({status:'invalid'})}
function ownStatus(deps,gameId){return id(gameId)?run(deps,'game9k_hub_own_status_draft',{p_game:gameId},parseOwnStatus,true,true):Promise.resolve({status:'invalid'})}
function publicProfile(deps,handle){return username(handle)?run(deps,'game9k_hub_public_profile_draft',{p_username:handle},parsePublicProfile,false,true):Promise.resolve({status:'invalid'})}
function publicReviews(deps,gameId){return id(gameId)?run(deps,'game9k_hub_public_reviews_draft',{p_game:gameId},parseReviews,false,false):Promise.resolve({status:'invalid'})}
// Cursor belongs to a game by caller convention and does not bind a snapshot.
function publicReviewPage(deps,gameId,after=null){
 if(!id(gameId)||(after!==null&&!id(after)))return Promise.resolve({status:'invalid'});
 const cursor=after?.toLowerCase()||null;
 return run(deps,'game9k_hub_public_review_page_draft',{p_game:gameId,p_after:cursor},x=>parseReviewPage(x,cursor),false,false);
}
// A cursor is meaningful only with the same username and status filter. A
// multi-request traversal is not a snapshot and may miss concurrent changes.
function publicGames(deps,handle,options={}){
 if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(k=>k!=='status'&&k!=='after'&&k!=='epoch'))return Promise.resolve({status:'invalid'});
 const {status=null,after=null,epoch=null}=options;
 if(!username(handle)||(status!==null&&!['played','playing','planned','dropped'].includes(status))||(after!==null&&!id(after))||(epoch!==null&&!id(epoch))||(after!==null&&epoch===null))return Promise.resolve({status:'invalid'});
 const cursor=after?.toLowerCase()||null,profileEpoch=epoch?.toLowerCase()||null;
 return run(deps,'game9k_hub_public_games_draft',{p_username:handle,p_status:status,p_after:cursor,p_epoch:profileEpoch},x=>parsePublicGames(x,status,cursor,profileEpoch),false,true);
}
module.exports={ownProfile,ownReview,ownStatus,publicProfile,publicReviews,publicGames,publicReviewPage};
