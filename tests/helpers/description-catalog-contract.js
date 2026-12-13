'use strict';
// Catalog validation shared by current-data checks and fictional publication
// tests. An explicit marker is provenance supplied by the reviewed publisher,
// not automatic language detection or proof that the writer is trustworthy.
const assert=require('node:assert/strict');
const legacy=require('../fixtures/legacy-description-coverage.json');
const legacyVi=new Set(legacy.vietnamese),legacyMulti=new Set(legacy.multilingual);
const LANGUAGES=['en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'];
function isEnglishSource(game,en){
 const entry=en[game.url];
 return !!entry && entry.sourceLanguage==='en' && entry.source===game.desc && entry.en===game.desc && typeof entry.en==='string' && !!entry.en.trim();
}
function checkVietnamese(games,vi,en){
 assert.ok(games.length>0);
 for(const game of games){
  const entry=vi[game.url];
  if(entry===undefined){assert.ok(!legacyVi.has(game.url) && isEnglishSource(game,en),`${game.titolo}: missing Vietnamese translation without English source provenance`);continue}
  assert.equal(entry?.source,game.desc,game.titolo);assert.ok(typeof entry.vi==='string' && entry.vi.trim(),game.titolo);
 }
}
function checkMultilingual(games,vi,multi,en){
 const byUrl=new Map(games.map(game=>[game.url,game]));
 for(const [url,item] of Object.entries(multi)){
  const game=byUrl.get(url);assert.ok(game,url);assert.equal(item?.source,game.desc,url);
  const partial=!legacyMulti.has(url) && isEnglishSource(game,en);
  if(partial)assert.ok(LANGUAGES.some(lang=>lang!=='en' && typeof item[lang]==='string' && item[lang].trim()),`${url}: empty partial translation`);
  for(const lang of LANGUAGES){
   if(partial && !Object.hasOwn(item,lang))continue;
   assert.ok(typeof item[lang]==='string' && item[lang].trim(),`${url}: ${lang}`);
  }
 }
 // Legacy catalog entries remain fully translated even if a marker is added
 // later. Removed games may leave the fixture without breaking a cleanup.
 for(const game of games)if(legacyMulti.has(game.url)){assert.ok(multi[game.url],game.titolo);assert.equal(vi[game.url]?.source,game.desc,game.titolo);assert.ok(vi[game.url]?.vi,game.titolo)}
}
module.exports={checkVietnamese,checkMultilingual,isEnglishSource};
