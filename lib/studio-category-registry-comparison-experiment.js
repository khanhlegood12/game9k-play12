'use strict';
// OFFLINE READ-ONLY EXPERIMENT. Neither caller-provided SHA nor comparison
// authorizes an import, validates registry publication, or locks GitHub/main.
const {buildMultilingualCatalogFixtureExperiment:build}=require('./studio-multilingual-catalog-fixture-experiment');
const {LANGUAGES}=require('./studio-submission-content');
const keyPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const validKey=value=>typeof value==='string'&&value.length<=60&&keyPattern.test(value);
const validLabel=value=>typeof value==='string'&&value.length<=1000&&!!value.trim()&&!/[\u0000-\u001f\u007f]/u.test(value)&&!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);
function compareCategoryRegistryExperiment({catalogSha,observedMainSha,categoriesText,translationsText,registryKeys}={}){
 if(typeof catalogSha!=='string'||!/^[a-f0-9]{40}$/.test(catalogSha)||observedMainSha!==catalogSha||!Array.isArray(registryKeys)||registryKeys.length>100000)throw Error('Category comparison unavailable');
 const registry=new Set();for(let i=0;i<registryKeys.length;i++){
  const prop=Object.getOwnPropertyDescriptor(registryKeys,String(i));if(!prop||!Object.hasOwn(prop,'value')||!validKey(prop.value)||registry.has(prop.value))throw Error('Category comparison unavailable');registry.add(prop.value);
 }
 const fixture=build({sourceSha:catalogSha,categoriesText,translationsText}),published=new Map(),names=new Map(LANGUAGES.map(language=>[language,new Set()]));
 for(const group of fixture.categories){
  for(const language of LANGUAGES){const label=group.labels[language];if(!validLabel(label))throw Error('Category comparison unavailable');const normalized=label.trim().normalize('NFKC').toLowerCase(),used=names.get(language);if(used.has(normalized))throw Error('Category comparison unavailable');used.add(normalized)}
  for(const key of group.aliases)published.set(key,group.category_key);
 }
 const catalogOnly=[...published].filter(([key])=>!registry.has(key)).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,canonicalKey])=>({key,canonicalKey,alias:key!==canonicalKey}));
 const registryOnly=[...registry].filter(key=>!published.has(key)).sort();
 return {catalogSha,catalogCategoryCount:fixture.expected_category_count,catalogKeyCount:published.size,registryKeyCount:registry.size,sharedKeyCount:published.size-catalogOnly.length,catalogOnly,registryOnly};
}
module.exports={compareCategoryRegistryExperiment};
