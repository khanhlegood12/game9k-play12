'use strict';
// Validate a trusted immutable catalog snapshot. Membership alone is not a
// publication authorization and does not fence later changes to GitHub main.
function categoryFromSnapshot(text,key){
 if(typeof text!=='string'||text.length>200000||typeof key!=='string')throw Error('Invalid category registry');
 let groups;try{groups=JSON.parse(text)}catch{throw Error('Invalid category registry')}
 if(!Array.isArray(groups)||!groups.length||groups.length>1000)throw Error('Invalid category registry');
 const slugs=new Set(),indices=new Set(),keys=new Set();let found;
 const validKey=value=>typeof value==='string'&&value.length<=60&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
 for(const g of groups){
  if(!g||typeof g!=='object'||Array.isArray(g)||!Number.isSafeInteger(g.index)||g.index<1||indices.has(g.index)||!validKey(g.slug)||slugs.has(g.slug)||!Array.isArray(g.keys)||!g.keys.length||g.keys.length>100)throw Error('Invalid category registry');
  indices.add(g.index);slugs.add(g.slug);
  for(const k of g.keys){if(!validKey(k)||keys.has(k))throw Error('Invalid category registry');keys.add(k)}
  if(g.keys.includes(key))found={index:g.index,slug:g.slug,keys:[...g.keys].sort()};
 }
 if(!found)throw Error('Submission category not in published catalog');
 return found;
}
function assertMatchingPublishedCategory(baseText,mainText,key){
 const base=categoryFromSnapshot(baseText,key),main=categoryFromSnapshot(mainText,key);
 if(JSON.stringify(base)!==JSON.stringify(main))throw Error('Published category changed; manual review required');
}
module.exports={categoryFromSnapshot,assertMatchingPublishedCategory};
