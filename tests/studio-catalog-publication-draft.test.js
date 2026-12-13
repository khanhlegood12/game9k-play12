'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const nonce=randomUUID(),key='fictional-'+nonce,name='Fictional category '+nonce;
const {prepareStudioPublicationDraft}=require('../lib/studio-catalog-publication-draft');
const {extractGames}=require('../scripts/catalog-maintenance');
const {translatedGameDescription}=require('../lib/game-description');
const categories=require('../data/categories.json'),translations=require('../data/translations.json');
const html='<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>';
const submission={id:nonce,titolo:'Example',url:'https://example.invalid/game-'+nonce,img:'https://example.invalid/image',english:'English description',language:'vi',localDescription:'Mô tả tiếng Việt'};
const base=()=>({html,categories,translations,descriptions:{en:{},vi:{},multilingual:{}},submission,decision:{kind:'new',key,name},reservedSlugs:['account','admin','api','studio','studios','about','family','funding','whitepaper']});
test('reviewed new category and descriptions form deterministic coherent publication files',()=>{
 const input=base(),original=JSON.stringify(input),files=prepareStudioPublicationDraft(input),again=prepareStudioPublicationDraft(input);assert.deepEqual(files,again);assert.equal(JSON.stringify(input),original);
 const groups=JSON.parse(files['data/categories.json']),copy=JSON.parse(files['data/translations.json']);const item=groups.at(-1);assert.deepEqual(item,{index:translations.vi[13].length,slug:key,keys:[key]});for(const lang of Object.keys(copy))assert.equal(copy[lang][13][item.index],name);
 const game=extractGames(files['index.html']).at(-1);assert.equal(game.categoria,key);assert.equal(game.desc,'English description');assert.equal(game.id,'studio-'+submission.id);
 const en=JSON.parse(files['data/descriptions-en.json']),vi=JSON.parse(files['data/descriptions-vi.json']);assert.equal(translatedGameDescription(game,'en',vi,{},en),'English description');assert.equal(translatedGameDescription(game,'vi',vi,{},en),'Mô tả tiếng Việt');assert.equal(translatedGameDescription(game,'fr',vi,{},en),null);
});
test('existing category can be selected without modifying the category registry',()=>{
 const input=base();input.decision={kind:'existing',key:'soccer'};input.submission={...submission,language:'fr',localDescription:'Description française'};const files=prepareStudioPublicationDraft(input);
 assert.equal(files['data/categories.json'],undefined);assert.equal(files['data/translations.json'],undefined);assert.equal(files['data/descriptions-vi.json'],undefined);
 const game=extractGames(files['index.html']).at(-1),multi=JSON.parse(files['data/descriptions-multilingual.json']);assert.equal(game.categoria,'soccer');assert.equal(translatedGameDescription(game,'fr',{},multi,{}),'Description française');assert.equal(translatedGameDescription({...game,desc:'changed'},'fr',{},multi,{}),null);
});
test('English only requires no additional local description file',()=>{
 const input=base();input.submission={...submission,language:'en',localDescription:undefined};const files=prepareStudioPublicationDraft(input);assert.ok(files['data/descriptions-en.json']);assert.equal(files['data/descriptions-vi.json'],undefined);assert.equal(files['data/descriptions-multilingual.json'],undefined);
});
test('fails closed on collisions, reserved paths, invalid language and duplicate URLs',()=>{
 for(const decision of [{kind:'new',key:'account',name:'Accounts'},{kind:'new',key:'puzzle',name:'Words'},{kind:'new',key:'other',name:' Puzzle '},{kind:'new',key:'../oops',name:'Words'},{kind:'existing',key:'unknown'}])assert.throws(()=>prepareStudioPublicationDraft({...base(),decision}));
 assert.throws(()=>prepareStudioPublicationDraft({...base(),submission:{...submission,language:'fr',localDescription:' '}}),/localized/);
 assert.throws(()=>prepareStudioPublicationDraft({...base(),descriptions:{en:{[submission.url]:{}},vi:{},multilingual:{}}}),/Duplicate/);
 const bad={...translations,vi:[...translations.vi]};bad.vi[13]=bad.vi[13].slice(1);assert.throws(()=>prepareStudioPublicationDraft({...base(),translations:bad}),/translations/);
});
test('production category input remains restricted unless an explicit reviewed set is passed',()=>{
 const {validateSubmission}=require('../lib/submission-catalog');const s={...submission,desc:submission.english,categoria:key};assert.throws(()=>validateSubmission(s),/category/);assert.doesNotThrow(()=>validateSubmission(s,new Set([key])));
});

test('each supported local language publishes only its explicitly tagged description',()=>{
 const {LANGUAGES}=require('../lib/studio-submission-content');
 for(const lang of LANGUAGES){
  const local='Fictional '+lang, input=base();input.decision={kind:'existing',key:'puzzle'};input.submission={...submission,language:lang,localDescription:lang==='en'?undefined:local};
  const files=prepareStudioPublicationDraft(input),game=extractGames(files['index.html']).at(-1),en=JSON.parse(files['data/descriptions-en.json']),vi=files['data/descriptions-vi.json']?JSON.parse(files['data/descriptions-vi.json']):{},multi=files['data/descriptions-multilingual.json']?JSON.parse(files['data/descriptions-multilingual.json']):{};
  assert.equal(translatedGameDescription(game,'en',vi,multi,en),'English description',lang);
  for(const target of LANGUAGES)if(target!=='en')assert.equal(translatedGameDescription(game,target,vi,multi,en),target===lang?local:null,`${lang} → ${target}`);
 }
});

test('untrusted game text remains data and locale-normalized category collisions fail closed',()=>{
 const input=base();input.submission={...submission,titolo:'</script><script>alert(1)</script>',english:'Text </script><img onerror=alert(1)>',localDescription:'Mô tả </script>'};
 const files=prepareStudioPublicationDraft(input),game=extractGames(files['index.html']).at(-1);assert.equal(game.titolo,input.submission.titolo);assert.equal(game.desc,input.submission.english);assert.equal(files['index.html'].includes(input.submission.titolo),false);assert.match(files['index.html'],/\\u003c\/script>/);
 assert.throws(()=>prepareStudioPublicationDraft({...base(),decision:{kind:'new',key:'fresh',name:'Ｐｕｚｚｌｅ'}}),/Category name unavailable/);
 assert.throws(()=>prepareStudioPublicationDraft({...base(),decision:{kind:'new',key:'fresh',name:' Giải đố '}}),/Category name unavailable/);
});


test('description limits match catalog UTF-16 limits for supplementary characters',()=>{
 const input=base();input.submission={...submission,english:'😀'.repeat(1500),localDescription:'😀'.repeat(1500)};
 const files=prepareStudioPublicationDraft(input);assert.equal(extractGames(files['index.html']).at(-1).desc,input.submission.english);
 assert.throws(()=>prepareStudioPublicationDraft({...input,submission:{...input.submission,english:input.submission.english+'a'}}),/English/);
 assert.throws(()=>prepareStudioPublicationDraft({...input,submission:{...input.submission,localDescription:input.submission.localDescription+'a'}}),/localized/);
});

test('publication prototype preserves the checked-in catalog and description entries',()=>{
 const actual={html:fs.readFileSync('index.html','utf8'),categories,translations,descriptions:{en:JSON.parse(fs.readFileSync('data/descriptions-en.json','utf8')),vi:JSON.parse(fs.readFileSync('data/descriptions-vi.json','utf8')),multilingual:JSON.parse(fs.readFileSync('data/descriptions-multilingual.json','utf8'))},submission,decision:{kind:'new',key,name},reservedSlugs:['account','admin','api','studio','studios','about','family','funding','whitepaper']};
 const before=extractGames(actual.html),original=JSON.stringify(actual),files=prepareStudioPublicationDraft(actual),after=extractGames(files['index.html']);
 assert.equal(JSON.stringify(actual),original);assert.deepEqual(after.slice(0,-1),before);assert.equal(after.at(-1).categoria,key);
 const outCategories=JSON.parse(files['data/categories.json']),outTranslations=JSON.parse(files['data/translations.json']);assert.deepEqual(outCategories.slice(0,-1),categories);
 for(const lang of Object.keys(translations))assert.deepEqual(outTranslations[lang][13].slice(0,-1),translations[lang][13]);
 const en=JSON.parse(files['data/descriptions-en.json']),vi=JSON.parse(files['data/descriptions-vi.json']);delete en[submission.url];delete vi[submission.url];assert.deepEqual(en,actual.descriptions.en);assert.deepEqual(vi,actual.descriptions.vi);
});


test('offline preview rejects ambiguous slug and alias identities regardless of proposed decision',()=>{
 // This malformed snapshot maps an existing category slug to another group.
 const ambiguous=categories.map((g,i)=>i===0?{...g,keys:[...g.keys,categories[1].slug]}:{...g});
 for(const decision of [{kind:'new',key,name},{kind:'existing',key:categories[0].keys[0]}])assert.throws(()=>prepareStudioPublicationDraft({...base(),categories:ambiguous,decision}),/Ambiguous category identity/);
 // A category's own canonical key may legitimately equal its slug.
 assert.doesNotThrow(()=>prepareStudioPublicationDraft({...base(),decision:{kind:'existing',key:'puzzle'}}));
});

test('offline publication blocks ambiguous or malformed category labels in every language',()=>{
 const {LANGUAGES}=require('../lib/studio-submission-content');
 for(const lang of LANGUAGES){
  const altered=structuredClone(translations),one=categories[0].index,two=categories[1].index;
  // Same language, different categories; test exact and normalized collisions.
  for(const value of [altered[lang][13][one],`  ${altered[lang][13][one]}  `]){
   altered[lang][13][two]=value;for(const decision of [{kind:'new',key,name},{kind:'existing',key:categories[0].keys[0]},{kind:'existing',key:categories[2].keys[0]}])assert.throws(()=>prepareStudioPublicationDraft({...base(),translations:altered,decision}),/Ambiguous category labels/,lang);
  }
  for(const invalid of ['', '  ', 'x\u0000y','x\ny','x\ud800y','x'.repeat(1001),null]){
   const bad=structuredClone(translations);bad[lang][13][one]=invalid;assert.throws(()=>prepareStudioPublicationDraft({...base(),translations:bad}),/Invalid category translations/,`${lang}:${JSON.stringify(invalid)}`);
  }
  const missing=structuredClone(translations);delete missing[lang][13][one];assert.throws(()=>prepareStudioPublicationDraft({...base(),translations:missing}),/Invalid category translations/,lang);
 }
});
test('normalization catches same-language lookalikes without conflating distinct languages',()=>{
 const ambiguous=structuredClone(translations),one=categories[0].index,two=categories[1].index;ambiguous.en[13][one]='Puzzle';ambiguous.en[13][two]='ＰＵＺＺＬＥ';assert.throws(()=>prepareStudioPublicationDraft({...base(),translations:ambiguous,decision:{kind:'existing',key:'sports'}}),/Ambiguous category labels/);
 const distinct=structuredClone(translations);distinct.en[13][one]='Unique shared phrase';distinct.fr[13][two]='Unique shared phrase';assert.doesNotThrow(()=>prepareStudioPublicationDraft({...base(),translations:distinct,decision:{kind:'existing',key:'sports'}}));
});
test('offline publication rejects malformed and raw-overlength category proposals',()=>{
 for(const invalid of ['x\u0000y','x\ud800y','\nWords','Words\t',' '.repeat(100)+'X','😀'.repeat(101)])assert.throws(()=>prepareStudioPublicationDraft({...base(),decision:{kind:'new',key,name:invalid}}),/Category name unavailable/);
 const files=prepareStudioPublicationDraft({...base(),decision:{kind:'new',key,name:'  New words 😀  '}});for(const lang of Object.keys(translations))assert.equal(JSON.parse(files['data/translations.json'])[lang][13].at(-1),'New words 😀');
});
