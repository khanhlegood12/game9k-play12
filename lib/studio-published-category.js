'use strict';
// Validate a trusted immutable catalog snapshot. Membership alone is not a
// publication authorization and does not fence later changes to GitHub main.
function categoryFromSnapshot(text,key){
 if(typeof text!=='string'||text.length>200000||typeof key!=='string')throw Error('Invalid category registry');
 let groups;try{groups=JSON.parse(text)}catch{throw Error('Invalid category registry')}
 if(!Array.isArray(groups)||!groups.length||groups.length>1000)throw Error('Invalid category registry');
 const slugs=new Map(),indices=new Set(),keys=new Map();let found;
 const validKey=value=>typeof value==='string'&&value.length<=60&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
 for(const g of groups){
  if(!g||typeof g!=='object'||Array.isArray(g)||!Number.isSafeInteger(g.index)||g.index<1||indices.has(g.index)||!validKey(g.slug)||slugs.has(g.slug)||!Array.isArray(g.keys)||!g.keys.length||g.keys.length>100)throw Error('Invalid category registry');
  indices.add(g.index);slugs.set(g.slug,g.index);
  for(const k of g.keys){if(!validKey(k)||keys.has(k))throw Error('Invalid category registry');keys.set(k,g.index)}
  if(g.keys.includes(key))found={index:g.index,slug:g.slug,keys:[...g.keys].sort()};
 }
 for(const [slug,index] of slugs)if(keys.has(slug)&&keys.get(slug)!==index)throw Error('Invalid category registry');
 if(!found)throw Error('Submission category not in published catalog');
 return found;
}
function assertMatchingPublishedCategory(baseText,mainText,key){
 const base=categoryFromSnapshot(baseText,key),main=categoryFromSnapshot(mainText,key);
 if(JSON.stringify(base)!==JSON.stringify(main))throw Error('Published category changed; manual review required');
}
// Category names are indexed in the translation table. Comparing the identity
// alone misses a label change that makes an older PR misleading to reviewers.
// This is not a lock: main may still change after these reads.
function assertMatchingPublishedCategoryLabels(baseCategories,baseLabels,mainLabels,key){
 const {LANGUAGES}=require('./studio-submission-content');
 const {index}=categoryFromSnapshot(baseCategories,key);
 const labels=text=>{
  if(typeof text!=='string'||text.length>2000000)throw Error('Invalid category translations');
  let value;try{value=JSON.parse(text)}catch{throw Error('Invalid category translations')}
  if(!value||typeof value!=='object'||Array.isArray(value)||JSON.stringify(Object.keys(value).sort())!==JSON.stringify([...LANGUAGES].sort()))throw Error('Invalid category translations');
  return LANGUAGES.map(lang=>{
   const label=value[lang]?.[13]?.[index];
   if(!Array.isArray(value[lang])||!Array.isArray(value[lang][13])||typeof label!=='string'||!label.trim()||label.length>1000||/[\u0000-\u001f\u007f]/u.test(label))throw Error('Invalid category translations');
   return label;
  });
 };
 if(JSON.stringify(labels(baseLabels))!==JSON.stringify(labels(mainLabels)))throw Error('Published category labels changed; manual review required');
}
module.exports={categoryFromSnapshot,assertMatchingPublishedCategory,assertMatchingPublishedCategoryLabels};
