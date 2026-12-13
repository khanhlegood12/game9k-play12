'use strict';
// Pure fictional snapshots; generated files and preview never leave memory.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {previewStudioCatalogDisplayDraft:preview}=require('../lib/studio-catalog-display-preview-draft'),{prepareStudioPublicationDraft:publish}=require('../lib/studio-catalog-publication-draft'),{extractGames}=require('../scripts/catalog-maintenance'),{translatedGameDescription,sourceDescriptionLanguage}=require('../lib/game-description'),{LANGUAGES}=require('../lib/studio-submission-content');
const groups=require('../data/categories.json'),translations=require('../data/translations.json');
const html='<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>';
test('fictional display matches offline-generated category and descriptions across all language pairs',()=>{
 for(const source of LANGUAGES)for(const decision of [{kind:'existing',key:'sports'},{kind:'new',key:'fictional-new',name:'Reviewed fictional name'}]){
  const descriptions=source==='en'?{en:'English source'}:{en:'English source',[source]:`Local ${source}`},proposal=decision.kind==='new'?'Studio proposal':null;
  const submission={id:'11111111-1111-4111-8111-111111111111',titolo:'Game',url:`https://example.invalid/game-${source}`,img:'https://example.invalid/image',english:descriptions.en,language:source,localDescription:source==='en'?null:descriptions[source]};
  const files=publish({html,categories:groups,translations,descriptions:{en:{},vi:{},multilingual:{}},submission,decision,reservedSlugs:['admin','studio']}),game=extractGames(files['index.html']).at(-1),en=JSON.parse(files['data/descriptions-en.json']),vi=files['data/descriptions-vi.json']?JSON.parse(files['data/descriptions-vi.json']):{},multi=files['data/descriptions-multilingual.json']?JSON.parse(files['data/descriptions-multilingual.json']):{},outTranslations=files['data/translations.json']?JSON.parse(files['data/translations.json']):translations;
  const category=decision.kind==='new'?JSON.parse(files['data/categories.json']).at(-1):groups.find(g=>g.keys.includes(decision.key));
  for(const locale of LANGUAGES){const result=preview({descriptions,decision,proposal,locale}),translated=translatedGameDescription(game,locale,vi,multi,en);assert.equal(result.category,outTranslations[locale][13][category.index],`${source}:${locale}`);assert.equal(result.description,translated||game.desc);assert.equal(result.descriptionLanguage,translated?locale:sourceDescriptionLanguage(game,en));assert.equal(result.fallback,!translated)}
 }
});
test('invalid fictional snapshots never generate a catalog preview',()=>{
 const input={descriptions:{en:'English'},decision:{kind:'existing',key:'puzzle'},proposal:null,locale:'en'};
 for(const changed of [{locale:'xx'},{descriptions:{fr:'Description'}},{descriptions:{en:'English',fr:'Français',vi:'Việt'}},{descriptions:{en:' '}},{decision:{kind:'existing',key:'missing'}},{decision:{kind:'existing',key:'puzzle',name:'Rename'}},{decision:{kind:'new',key:'new',name:'Name'},proposal:null}])assert.throws(()=>preview({...input,...changed}),/Invalid/);
});

test('viewer selector has a label in every supported language',()=>{const labels=require('../data/studio-viewer-language-draft.json');assert.deepEqual(Object.keys(labels).sort(),[...LANGUAGES].sort());for(const value of Object.values(labels))assert.ok(typeof value==='string'&&value.trim())});
