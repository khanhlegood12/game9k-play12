'use strict';
// Fictional/offline fixture construction only. A supplied SHA and two JSON
// strings do not prove provenance, completeness of a Git tree, or freshness.
// Nothing here reads GitHub, writes SQL, reserves a route, or authorizes a PR.
const {LANGUAGES}=require('./studio-submission-content');
const validKey=s=>typeof s==='string'&&s.length<=60&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function buildMultilingualCatalogFixtureExperiment({sourceSha,categoriesText,translationsText}){
 if(typeof sourceSha!=='string'||!/^[a-f0-9]{40}$/.test(sourceSha)||typeof categoriesText!=='string'||categoriesText.length>200000||typeof translationsText!=='string'||translationsText.length>2000000)throw Error('Invalid fixture input');
 let groups,translations;try{groups=JSON.parse(categoriesText);translations=JSON.parse(translationsText)}catch{throw Error('Invalid fixture JSON')}
 if(!Array.isArray(groups)||!groups.length||groups.length>1000||!plain(translations)||JSON.stringify(Object.keys(translations).sort())!==JSON.stringify([...LANGUAGES].sort()))throw Error('Invalid fixture registry');
 const labels=LANGUAGES.map(lang=>translations[lang]?.[13]);
 if(labels.some(list=>!Array.isArray(list)||list.length>2000||list.length!==labels[0].length||list.some(label=>typeof label!=='string'||!label.trim()||label.length>1000||/[\u0000-\u001f\u007f]/u.test(label))))throw Error('Invalid fixture labels');
 const keys=new Map(),slugs=new Map(),indices=new Set(),categories=[];
 for(const group of groups){
  if(!plain(group)||!Number.isSafeInteger(group.index)||group.index<1||group.index>=labels[0].length||indices.has(group.index)||!validKey(group.slug)||slugs.has(group.slug)||!Array.isArray(group.keys)||!group.keys.length||group.keys.length>100)throw Error('Invalid fixture category');
  indices.add(group.index);slugs.set(group.slug,group.index);
  for(const key of group.keys){if(!validKey(key)||keys.has(key))throw Error('Invalid fixture category');keys.set(key,group.index)}
  categories.push({category_key:group.keys[0],slug:group.slug,aliases:[...group.keys],labels:Object.fromEntries(LANGUAGES.map((lang,i)=>[lang,labels[i][group.index]]))});
 }
 for(const [slug,index] of slugs)if(keys.has(slug)&&keys.get(slug)!==index)throw Error('Ambiguous fixture identity');
 return {source_sha:sourceSha,expected_category_count:categories.length,categories};
}
module.exports={buildMultilingualCatalogFixtureExperiment};
