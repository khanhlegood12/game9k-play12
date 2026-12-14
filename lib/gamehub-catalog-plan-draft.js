'use strict';
// Offline thought experiment only. No I/O, DB client, credentials or executor.
// Inputs must come from a trusted, complete, consistent snapshot. The output is
// NOT an authorization, migration, synchronization protocol or safe SQL plan.
const {validateRegistryTransition,compareLocalCatalog}=require('./gamehub-catalog-registry-draft');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, HASH=/^[0-9a-f]{64}$/;
const sorted=items=>[...items].sort();
function snapshotRows(rows){
 if(!Array.isArray(rows)||rows.length>10000)throw Error('Invalid catalog snapshot');
 const ids=new Set(),keys=new Set();let count=0;
 return rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='aliasKeys,id,primaryKey'||typeof row.id!=='string'||!UUID.test(row.id)||ids.has(row.id)||typeof row.primaryKey!=='string'||!HASH.test(row.primaryKey)||!Array.isArray(row.aliasKeys)||!row.aliasKeys.length||row.aliasKeys.length>11)throw Error('Invalid catalog snapshot');
  ids.add(row.id);const aliases=[];
  for(const key of row.aliasKeys){if(typeof key!=='string'||!HASH.test(key)||keys.has(key)||++count>50000)throw Error('Invalid catalog snapshot');keys.add(key);aliases.push(key)}
  if(!aliases.includes(row.primaryKey))throw Error('Invalid catalog snapshot');
  return {id:row.id,primaryKey:row.primaryKey,aliasKeys:sorted(aliases)};
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
function copyRegistry(rows){return rows.map(row=>({id:row.id,primaryUrl:row.primaryUrl,aliases:[...row.aliases]}))}
function compareSnapshot(expected,actual){
 if(expected.length!==actual.length)throw Error('Catalog snapshot differs from previous registry');
 for(let i=0;i<expected.length;i++){
  const a=expected[i],b=actual[i],keys=sorted([a.primaryKey,...a.aliasKeys]);
  if(a.id!==b.id||a.primaryKey!==b.primaryKey||keys.length!==b.aliasKeys.length||keys.some((key,n)=>key!==b.aliasKeys[n]))throw Error('Catalog snapshot differs from previous registry');
 }
}
async function planCatalogExperiment({previous,next,sourceGames,snapshot,cryptoApi=globalThis.crypto}={}){
 // Validate and copy before hashing awaits, so later ordinary caller mutation
 // does not alter which registry or snapshot is compared. Not a hostile-object
 // sandbox: callers must not pass proxies/getters or untrusted in-process code.
 validateRegistryTransition(previous,next);
 const oldRegistry=copyRegistry(previous),newRegistry=copyRegistry(next),actual=snapshotRows(snapshot);
 const games=Array.isArray(sourceGames)?sourceGames.map(g=>g&&typeof g==='object'?{titolo:g.titolo,url:g.url,img:g.img}:g):sourceGames;
 const before=await compareLocalCatalog({sourceGames:games,registry:oldRegistry,cryptoApi});
 const after=await compareLocalCatalog({sourceGames:games,registry:newRegistry,cryptoApi});
 if(after.unmapped.length)throw Error('Catalog contains unmapped games');
 compareSnapshot(before.records,actual);
 const old=new Map(before.records.map(row=>[row.id,row]));
 const additions=[],aliases=[],primaryChanges=[];
 for(const row of after.records){
  const prior=old.get(row.id),nextKeys=sorted([row.primaryKey,...row.aliasKeys]);
  if(!prior){additions.push(Object.freeze({id:row.id,primaryKey:row.primaryKey,aliasKeys:Object.freeze(nextKeys)}));continue}
  const oldKeys=new Set([prior.primaryKey,...prior.aliasKeys]);
  for(const key of nextKeys)if(!oldKeys.has(key))aliases.push(Object.freeze({id:row.id,key}));
  if(prior.primaryKey!==row.primaryKey)primaryChanges.push(Object.freeze({id:row.id,expectedPrimaryKey:prior.primaryKey,nextPrimaryKey:row.primaryKey}));
 }
 return Object.freeze({additions:Object.freeze(additions),aliases:Object.freeze(aliases),primaryChanges:Object.freeze(primaryChanges)});
}
module.exports={planCatalogExperiment};
