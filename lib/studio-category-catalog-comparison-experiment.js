'use strict';
// UNWIRED AND READ-ONLY. Supplied SHA/text pairs are not verified commits,
// catalog history, current GitHub state, a synchronization plan, or permission.
const {compareCategoryRegistryExperiment:validate}=require('./studio-category-registry-comparison-experiment');
const {LANGUAGES}=require('./studio-submission-content');
function snapshot({sha,categoriesText,translationsText}={}){
 validate({catalogSha:sha,observedMainSha:sha,categoriesText,translationsText,registryKeys:[]});
 const groups=JSON.parse(categoriesText),translations=JSON.parse(translationsText),keys=new Map(),canonical=new Map();
 for(const group of groups){
  const identity={canonicalKey:group.keys[0],slug:group.slug,index:group.index};
  const labels=Object.fromEntries(LANGUAGES.map(lang=>[lang,translations[lang][13][group.index]]));
  canonical.set(identity.canonicalKey,{identity,labels});for(const key of group.keys)keys.set(key,identity);
 }
 return {sha,keys,canonical};
}
const sorted=values=>[...values].sort((a,b)=>a<b?-1:a>b?1:0);
function compareCategoryCatalogsExperiment({before,after}={}){
 const old=snapshot(before),next=snapshot(after);
 // A single immutable commit cannot contain two different versions of a file.
 // The caller can still lie about either SHA; equality is not provenance.
 if(old.sha===next.sha&&(before.categoriesText!==after.categoriesText||before.translationsText!==after.translationsText))throw Error('Catalog comparison unavailable');
 const added=[],removed=[],identityChanges=[],labelChanges=[];
 for(const key of sorted(next.keys.keys()))if(!old.keys.has(key))added.push({key,...next.keys.get(key)});
 for(const key of sorted(old.keys.keys())){
  const original=old.keys.get(key),current=next.keys.get(key);if(!current){removed.push({key,...original});continue}
  const changes=['canonicalKey','slug','index'].filter(field=>original[field]!==current[field]);if(changes.length)identityChanges.push({key,changes,before:{...original},after:{...current}});
 }
 // Labels are compared for shared first keys only. A first key is a useful
 // observation anchor, not an immutable identity or a claim of equivalence.
 for(const canonicalKey of sorted(old.canonical.keys())){
  const original=old.canonical.get(canonicalKey),current=next.canonical.get(canonicalKey);if(!current)continue;
  for(const language of LANGUAGES)if(original.labels[language]!==current.labels[language])labelChanges.push({canonicalKey,language,before:original.labels[language],after:current.labels[language]});
 }
 return {beforeSha:old.sha,afterSha:next.sha,added,removed,identityChanges,labelChanges};
}
module.exports={compareCategoryCatalogsExperiment};
