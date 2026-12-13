'use strict';
// Fictional presentation only: not a catalog snapshot, review, authorization,
// publication, collision reservation, or proof a translation exists on GitHub.
const {LANGUAGES,validateDescriptions}=require('./studio-submission-content');
const {translatedGameDescription,sourceDescriptionLanguage}=require('./game-description');
const groups=require('../data/categories.json'),translations=require('../data/translations.json');
function previewStudioCatalogDisplayDraft({descriptions,decision,proposal,locale}={}){
 if(!LANGUAGES.includes(locale)||!descriptions||typeof descriptions!=='object'||Array.isArray(descriptions)||!Object.hasOwn(descriptions,'en'))throw Error('Invalid preview');
 const keys=Object.keys(descriptions),local=keys.filter(k=>k!=='en');
 if(local.length>1||keys.some(k=>!LANGUAGES.includes(k)))throw Error('Invalid preview');
 const sourceLanguage=local[0]||'en',validated=validateDescriptions(descriptions.en,sourceLanguage,descriptions[sourceLanguage]);
 if(!decision||typeof decision!=='object'||Array.isArray(decision))throw Error('Invalid preview');
 let category;
 if(decision.kind==='existing'){
  const group=groups.find(g=>g.keys.includes(decision.key));if(!group||Object.hasOwn(decision,'name'))throw Error('Invalid preview');category=translations[locale][13][group.index];
 }else if(decision.kind==='new'){
  if(typeof proposal!=='string'||!proposal.trim()||typeof decision.name!=='string'||!decision.name.trim())throw Error('Invalid preview');category=decision.name.trim();
 }else throw Error('Invalid preview');
 // Model the same en/vi/multilingual source-linked files as the offline
 // publisher. The identifier is a fixed fictional key, never a network URL.
 const game={url:'fictional-preview',desc:validated.en},en={[game.url]:{source:game.desc,en:game.desc,sourceLanguage:'en'}},vi={},multi={};
 if(sourceLanguage==='vi')vi[game.url]={source:game.desc,vi:validated.vi};
 else if(sourceLanguage!=='en')multi[game.url]={source:game.desc,[sourceLanguage]:validated[sourceLanguage]};
 const translated=translatedGameDescription(game,locale,vi,multi,en);
 return {category,description:translated||game.desc,descriptionLanguage:translated?locale:sourceDescriptionLanguage(game,en),fallback:!translated};
}
module.exports={previewStudioCatalogDisplayDraft};
