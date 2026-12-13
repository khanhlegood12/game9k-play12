'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {translatedGameDescription:translate,sourceDescriptionLanguage:sourceLanguage}=require('../lib/game-description');
const {LANGUAGES}=require('../lib/studio-submission-content');
const game={url:'https://example.invalid/game',desc:'English source'},en={[game.url]:{source:game.desc,en:game.desc,sourceLanguage:'en'}},vi={[game.url]:{source:game.desc,vi:'Mô tả'}},multi={[game.url]:{source:game.desc,fr:'Description française'}};
test('source-linked translations and explicit English provenance retain their intended behavior',()=>{
 assert.equal(translate(game,'en',vi,multi,en),'English source');assert.equal(translate(game,'vi',vi,multi,en),'Mô tả');assert.equal(translate(game,'fr',vi,multi,en),'Description française');assert.equal(sourceLanguage(game,en),'en');
 for(const lang of LANGUAGES.filter(x=>!['en','vi','fr'].includes(x)))assert.equal(translate(game,lang,vi,multi,en),null,lang);
 const legacy={[game.url]:{source:game.desc,en:'Legacy translated English'}};assert.equal(translate(game,'en',vi,multi,legacy),'Legacy translated English');assert.equal(sourceLanguage(game,legacy),undefined);
 for(const altered of [{...game,desc:'Changed'}, {...game,url:'https://example.invalid/new'}]){for(const lang of LANGUAGES)assert.equal(translate(altered,lang,vi,multi,en),null,lang);assert.equal(sourceLanguage(altered,en),undefined)}
});
test('conflicting or malformed English provenance never asserts a translation or source language',()=>{
 for(const entry of [{source:game.desc,en:'Different English',sourceLanguage:'en'},{source:game.desc,en:game.desc,sourceLanguage:'vi'},{source:game.desc,en:game.desc,sourceLanguage:null},{source:'Old',en:game.desc,sourceLanguage:'en'},{source:game.desc,en:' ',sourceLanguage:'en'},{source:game.desc,sourceLanguage:'en'},null,[],false]){const bad={[game.url]:entry};assert.equal(translate(game,'en',vi,multi,bad),null,JSON.stringify(entry));assert.equal(sourceLanguage(game,bad),undefined,JSON.stringify(entry))}
});
test('bad games, missing files, unsupported locales and inherited fields fail closed',()=>{
 for(const invalid of [null,undefined,{},[],{url:game.url},{url:game.url,desc:''},{url:game.url,desc:' '},{url:[],desc:game.desc}]){assert.equal(translate(invalid,'fr',vi,multi,en),null);assert.equal(sourceLanguage(invalid,en),undefined)}
 for(const value of [null,undefined,[],false,'bad']){assert.equal(translate(game,'vi',value,multi,en),null);assert.equal(translate(game,'fr',vi,value,en),null);assert.equal(translate(game,'en',vi,multi,value),null);assert.equal(sourceLanguage(game,value),undefined)}
 for(const lang of ['xx','__proto__','constructor',null,undefined,1])assert.equal(translate(game,lang,vi,{[game.url]:{source:game.desc,[lang]:'Not a supported locale'}},en),null);
 const inherited=Object.create({[game.url]:{source:game.desc,vi:'Inherited'}});assert.equal(translate(game,'vi',inherited,multi,en),null);const badEntry=Object.create({source:game.desc,vi:'Inherited'});assert.equal(translate(game,'vi',{[game.url]:badEntry},multi,en),null);
 const sourceInherited=Object.create({source:game.desc});sourceInherited.vi='Fake';assert.equal(translate(game,'vi',{[game.url]:sourceInherited},multi,en),null);const valueInherited=Object.create({vi:'Fake'});valueInherited.source=game.desc;assert.equal(translate(game,'vi',{[game.url]:valueInherited},multi,en),null);
});
