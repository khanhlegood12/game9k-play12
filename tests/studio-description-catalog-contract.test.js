'use strict';
// Use only fictional additions over checked-in catalog files. No network.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const {prepareStudioPublicationDraft}=require('../lib/studio-catalog-publication-draft');
const {extractGames}=require('../scripts/catalog-maintenance');
const {translatedGameDescription,sourceDescriptionLanguage}=require('../lib/game-description');
const {checkVietnamese,checkMultilingual}=require('./helpers/description-catalog-contract');
const categories=require('../data/categories.json'),translations=require('../data/translations.json');
const vi=require('../data/descriptions-vi.json'),en=require('../data/descriptions-en.json'),multi=require('../data/descriptions-multilingual.json');
const {LANGUAGES}=require('../lib/studio-submission-content');
const html=fs.readFileSync('index.html','utf8'),oldGames=extractGames(html),id=randomUUID(),url='https://example.invalid/fictional-game-'+id;
function build(language){
 const submission={id,titolo:'Fictional game',url,img:'https://example.invalid/image',english:'English fictional description',language,localDescription:language==='en'?undefined:`Fictional translation ${language}`};
 const files=prepareStudioPublicationDraft({html,categories,translations,descriptions:{en,vi,multilingual:multi},submission,decision:{kind:'existing',key:'puzzle'},reservedSlugs:[]});
 return {games:extractGames(files['index.html']),en:JSON.parse(files['data/descriptions-en.json']),vi:files['data/descriptions-vi.json']?JSON.parse(files['data/descriptions-vi.json']):vi,multi:files['data/descriptions-multilingual.json']?JSON.parse(files['data/descriptions-multilingual.json']):multi};
}
test('each proposed source/local pair passes current catalog contracts without fabricating translations',()=>{
 for(const language of LANGUAGES){
  const data=build(language),game=data.games.at(-1);assert.equal(data.games.length,oldGames.length+1);assert.equal(data.en[url].sourceLanguage,'en');assert.equal(sourceDescriptionLanguage(game,data.en),'en');checkVietnamese(data.games,data.vi,data.en);checkMultilingual(data.games,data.vi,data.multi,data.en);
  for(const target of LANGUAGES){const got=translatedGameDescription(game,target,data.vi,data.multi,data.en);assert.equal(got,target==='en'?game.desc:target===language?`Fictional translation ${language}`:null,`${language} -> ${target}`)}
  assert.equal(sourceDescriptionLanguage({...game,desc:'Changed'},data.en),undefined);
 }
});
test('missing, stale or false provenance cannot excuse lost Vietnamese translations',()=>{
 const data=build('fr'),game=data.games.at(-1);for(const replacement of [undefined,{source:game.desc,en:game.desc},{source:game.desc,en:'Other',sourceLanguage:'en'},{source:'Stale',en:game.desc,sourceLanguage:'en'},{source:game.desc,en:game.desc,sourceLanguage:'vi'}]){
  const altered={...data.en,[url]:replacement};assert.throws(()=>checkVietnamese(data.games,data.vi,altered),/missing Vietnamese/);assert.throws(()=>checkMultilingual(data.games,data.vi,data.multi,altered),/fictional-game/);assert.equal(sourceDescriptionLanguage(game,altered),undefined);
 }
 const legacy=oldGames.find(g=>g.categoria==='2048'),missingVi={...data.vi};delete missingVi[legacy.url];assert.throws(()=>checkVietnamese(data.games,missingVi,data.en),/missing Vietnamese/);
 const forgedLegacy={...data.en,[legacy.url]:{source:legacy.desc,en:legacy.desc,sourceLanguage:'en'}};assert.throws(()=>checkVietnamese(data.games,missingVi,forgedLegacy),/missing Vietnamese/);
 const staleVi={...data.vi,[url]:{source:'Wrong',vi:'Fake'}};assert.throws(()=>checkVietnamese(data.games,staleVi,data.en));
 const incompleteLegacy={...data.multi,[legacy.url]:{source:legacy.desc,en:'Only English'}};assert.throws(()=>checkMultilingual(data.games,data.vi,incompleteLegacy,data.en));
 const blank={...data.multi,[url]:{source:game.desc,fr:' '}};assert.throws(()=>checkMultilingual(data.games,data.vi,blank,data.en),/empty partial/);
});
