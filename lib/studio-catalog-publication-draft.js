'use strict';
// Pure, unwired experiment. Its inputs MUST be read at one immutable Git
// revision and its output reviewed and checked against the Git tree before PR
// creation. This function does not authorize a review or publish anything.
const { addSubmissionToCatalog } = require('./submission-catalog');
const { LANGUAGES, validateDescriptions } = require('./studio-submission-content');
const keyPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const normal = s => s.trim().normalize('NFKC').toLowerCase();
const plainObject = x => !!x && typeof x === 'object' && !Array.isArray(x);

function prepareStudioPublicationDraft({html, categories, translations, descriptions, submission, decision, reservedSlugs}) {
 if (typeof html !== 'string' || !Array.isArray(categories) || !categories.length || !plainObject(translations) || !plainObject(descriptions) || !plainObject(submission) || !plainObject(decision) || !Array.isArray(reservedSlugs) || reservedSlugs.some(x=>typeof x!=='string'||!keyPattern.test(x))) throw Error('Invalid publication input');
 const requiredFiles=['en','vi','multilingual'];
 if (requiredFiles.some(k=>!plainObject(descriptions[k]))) throw Error('Invalid description files');
 const langs=Object.keys(translations).sort();
 if (JSON.stringify(langs)!==JSON.stringify([...LANGUAGES].sort())) throw Error('Invalid language registry');
 const labels=LANGUAGES.map(lang=>translations[lang]?.[13]);
 if (labels.some(x=>!Array.isArray(x) || x.length!==labels[0].length || x.some(v=>typeof v!=='string' || !v.trim()))) throw Error('Invalid category translations');
 const keys=new Set(), slugs=new Set(reservedSlugs), indices=new Set(), names=new Set(), keyOwners=new Map(), slugOwners=new Map();
 for(const category of categories){
  if(!plainObject(category)||!Number.isSafeInteger(category.index)||category.index<1||category.index>=labels[0].length||indices.has(category.index)||typeof category.slug!=='string'||!keyPattern.test(category.slug)||slugs.has(category.slug)||!Array.isArray(category.keys)||!category.keys.length)throw Error('Invalid category registry');
  indices.add(category.index);slugs.add(category.slug);slugOwners.set(category.slug,category.index);
  for(const key of category.keys){if(typeof key!=='string'||!keyPattern.test(key)||keys.has(key))throw Error('Invalid category key');keys.add(key);keyOwners.set(key,category.index)}
  for(const label of labels)names.add(normal(label[category.index]));
 }
 // A slug may also be an alias of its own category, but never of another.
 // An ambiguous snapshot cannot safely determine existing category identity.
 for(const [slug,index] of slugOwners)if(keyOwners.has(slug)&&keyOwners.get(slug)!==index)throw Error('Ambiguous category identity');
 let selected, nextCategories=categories, nextTranslations=translations;
 if(decision.kind==='existing'){
  if(typeof decision.key!=='string'||!keys.has(decision.key))throw Error('Unknown category');
  selected=decision.key;
 }else if(decision.kind==='new'){
  if(typeof decision.key!=='string'||decision.key.length>60||!keyPattern.test(decision.key)||keys.has(decision.key)||slugs.has(decision.key))throw Error('Category key unavailable');
  if(typeof decision.name!=='string'||!decision.name.trim()||[...decision.name.trim()].length>100||/[\u0000-\u001f\u007f]/u.test(decision.name)||names.has(normal(decision.name)))throw Error('Category name unavailable');
  selected=decision.key;
  const index=labels[0].length;
  nextCategories=[...categories,{index,slug:selected,keys:[selected]}];
  // Until reviewed translations exist, display the approved name verbatim for
  // each language. Never fabricate translations or change existing labels.
  nextTranslations=Object.fromEntries(LANGUAGES.map(lang=>{const value=[...translations[lang]];value[13]=[...value[13],decision.name.trim()];return [lang,value]}));
 }else throw Error('Invalid category decision');
 const desc=validateDescriptions(submission.english,submission.language,submission.localDescription);
 if(typeof submission.url!=='string'||requiredFiles.some(k=>Object.hasOwn(descriptions[k],submission.url)))throw Error('Duplicate description entry');
 const game={...submission,desc:desc.en,categoria:selected};
 const newHtml=addSubmissionToCatalog(html,game,new Set([...keys,selected]));
 const files={'index.html':newHtml};
 if(nextCategories!==categories){files['data/categories.json']=JSON.stringify(nextCategories,null,2)+'\n';files['data/translations.json']=JSON.stringify(nextTranslations,null,2)+'\n'}
 // Persist source provenance so missing translations can be distinguished
 // from a legacy entry that accidentally lost its Vietnamese translation.
 const entry={source:desc.en,en:desc.en,sourceLanguage:'en'};
 files['data/descriptions-en.json']=JSON.stringify({...descriptions.en,[submission.url]:entry},null,2)+'\n';
 if(submission.language==='vi')files['data/descriptions-vi.json']=JSON.stringify({...descriptions.vi,[submission.url]:{source:desc.en,vi:desc.vi}},null,2)+'\n';
 else if(submission.language!=='en')files['data/descriptions-multilingual.json']=JSON.stringify({...descriptions.multilingual,[submission.url]:{source:desc.en,[submission.language]:desc[submission.language]}},null,2)+'\n';
 return files;
}
module.exports={prepareStudioPublicationDraft};
