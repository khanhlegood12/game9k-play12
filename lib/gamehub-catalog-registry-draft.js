'use strict';
// Offline comparison experiment, never a database writer or a trust proof.
// Input must be locally reviewed; no client-provided registry or network.
const {validateProgressGameUrl,progressGameKey}=require('./progress-game-key');
const {buildGamehubDemoCatalog}=require('./gamehub-demo-catalog');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function inspect(registry){
 if(!Array.isArray(registry)||registry.length>10000)throw Error('Invalid registry');
 const owners=new Map(),ids=new Map();let count=0;
 for(const row of registry){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='aliases,id,primaryUrl'||typeof row.id!=='string'||!UUID.test(row.id)||ids.has(row.id)||!Array.isArray(row.aliases)||row.aliases.length>10)throw Error('Invalid registry');
  const urls=[row.primaryUrl,...row.aliases];
  for(const url of urls){validateProgressGameUrl(url);if(owners.has(url)||++count>50000)throw Error('Ambiguous registry');owners.set(url,row.id)}
  ids.set(row.id,{id:row.id,primaryUrl:row.primaryUrl,aliases:[...row.aliases]});
 }
 return {ids,owners};
}
// Older IDs and URL aliases must never silently disappear or change owner.
// Retired games remain registered; active/public state needs separate review.
function validateRegistryTransition(previous,next){
 const before=inspect(previous),after=inspect(next);
 for(const id of before.ids.keys())if(!after.ids.has(id))throw Error('Registry identity removed');
 for(const [url,id] of before.owners)if(after.owners.get(url)!==id)throw Error('Registry URL history changed');
 return true;
}
async function compareLocalCatalog({sourceGames,registry,cryptoApi=globalThis.crypto}={}){
 const {ids,owners}=inspect(registry),games=buildGamehubDemoCatalog(sourceGames),hashOwners=new Map(),hashByUrl=new Map();
 // Hash all historical aliases too, not only the currently published URLs.
 // Equal digests for different exact URLs fail closed, even if identities match.
 for(const url of new Set([...owners.keys(),...games.map(g=>g.url)])){
  const hash=await progressGameKey(url,cryptoApi),existing=hashOwners.get(hash);
  if(existing!==undefined&&existing!==url)throw Error('Game key collision');hashOwners.set(hash,url);hashByUrl.set(url,hash);
 }
 const present=new Set(games.map(g=>g.url)),records=[];
 for(const row of ids.values()){
  const urls=[row.primaryUrl,...row.aliases];records.push(Object.freeze({id:row.id,primaryKey:hashByUrl.get(row.primaryUrl),aliasKeys:Object.freeze(row.aliases.map(url=>hashByUrl.get(url))),presentKeys:Object.freeze(urls.filter(url=>present.has(url)).map(url=>hashByUrl.get(url)))}));
 }
 const unmapped=games.filter(g=>!owners.has(g.url)).map(g=>Object.freeze({url:g.url,key:hashByUrl.get(g.url)}));
 records.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);unmapped.sort((a,b)=>a.url<b.url?-1:a.url>b.url?1:0);
 return Object.freeze({records:Object.freeze(records),unmapped:Object.freeze(unmapped)});
}
module.exports={validateRegistryTransition,compareLocalCatalog};
