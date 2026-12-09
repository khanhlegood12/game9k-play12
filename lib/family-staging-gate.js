'use strict';
// Configuration gate only. It cannot prove a project contains test accounts.
function isFamilyStagingAvailable({nodeEnv,vercelEnv,stagingEnabled,url,stagingUrl}={}){
 return nodeEnv==='development'&&vercelEnv!=='production'&&stagingEnabled==='1'&&
 typeof url==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)&&url===stagingUrl&&
 url!=='https://cqzxuvhtwpfakfgjjpal.supabase.co';
}
module.exports={isFamilyStagingAvailable};
