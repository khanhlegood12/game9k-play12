'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const babel=require('next/dist/compiled/babel/bundle');
function loadComponent(component='studio-submission-details-fields'){
 const file=path.resolve('app/components/'+component+'.js'),source=fs.readFileSync(file,'utf8');
 const output=babel.core().transformSync(source,{filename:file,babelrc:false,configFile:false,presets:[[babel.presetReact().default,{runtime:'classic'}]],plugins:[babel.pluginTransformModulesCommonjs().default]}).code;
 // JSX classic runtime requires React in scope in this isolated test.
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=function(request){if(request==='./studio-category-search')return {__esModule:true,default:loadComponent('studio-category-search')};if(request==='./studio-category-name-input-draft')return {__esModule:true,default:loadComponent('studio-category-name-input-draft')};return Module.prototype.require.call(this,request)};m._compile('var React=require("react");\n'+output,file);return m.exports.default;
}
test('prototype renders one English and the selected local description for every supported language',()=>{
 const Component=loadComponent(),labels=require('../data/studio-submission-details-fields.json'),fn=()=>{};
 for(const lang of Object.keys(labels)){
  const html=renderToStaticMarkup(React.createElement(Component,{lang,category:'__proposal__',onCategoryChange:fn,proposal:'Example',onProposalChange:fn,drafts:{en:'English',vi:'Việt',fr:'Français'},onDraftChange:fn}));
  assert.match(html,/name="description-en"/);assert.match(html,/name="category-proposal"/);assert.match(html,/required=""/);assert.match(html,/name="category"/);assert.match(html,/name="category-search"/);assert.match(html,/value="__proposal__"/);
  if(lang==='en')assert.doesNotMatch(html,/name="description-local"/);else assert.match(html,new RegExp(`name="description-local" lang="${lang}"`));
 }
});
test('demo route remains development-only and requires explicit opt-in',()=>{
 const source=fs.readFileSync('app/studio-submission-demo/page.js','utf8');assert.match(source,/NODE_ENV!=='development'/);assert.match(source,/VERCEL_ENV==='production'/);assert.match(source,/STUDIO_SUBMISSION_DEMO!=='1'/);assert.match(source,/notFound\(\)/);
});

test('review prototype presents proposed-name editing for every supported language',()=>{
 const Component=loadComponent('studio-category-review-draft'),labels=require('../data/studio-category-review-draft.json');
 assert.deepEqual(Object.keys(labels).sort(),Object.keys(require('../data/studio-submission-details-fields.json')).sort());
 for(const [lang,copy] of Object.entries(labels)){
  assert.equal(copy.length,8);assert.ok(copy.every(text=>typeof text==='string'&&text.trim()));
  const html=renderToStaticMarkup(React.createElement(Component,{lang,proposedName:'Word Games',reservedSlugs:['account'],onDecision:()=>{}}));
  assert.match(html,/name="review-category"/);assert.match(html,/name="category-search"/);assert.match(html,/value="__new__"/);assert.match(html,/name="review-category-name"/);assert.match(html,/name="review-category-key"/);
 }
});

test('review prototype retains the submitted existing category instead of silently choosing another',()=>{
 const Component=loadComponent('studio-category-review-draft');
 for(const key of require('../data/categories.json').flatMap(group=>group.keys)){
  const html=renderToStaticMarkup(React.createElement(Component,{lang:'en',proposedName:null,submittedCategory:key,reservedSlugs:[],onDecision:()=>{}}));
  assert.match(html,new RegExp(`<option value="${key}" selected="">`));assert.doesNotMatch(html,/name="review-category-name"/);
 }
 for(const value of [null,'unknown']){
  const html=renderToStaticMarkup(React.createElement(Component,{lang:'en',proposedName:null,submittedCategory:value,reservedSlugs:[],onDecision:()=>{}}));
  assert.match(html,/<option value="" disabled="" selected="">/);assert.match(html,/name="review-category" required=""/);
 }
});

test('production category limitation is persistent and associated with search and select',()=>{
 const Component=loadComponent('studio-category-search'),messages=require('../data/studio-category-search.json');
 for(const [lang,copy] of Object.entries(messages)){
  const html=renderToStaticMarkup(React.createElement(Component,{lang,label:'Category',value:'puzzle',onChange:()=>{},showProposalLimitation:true}));
  const id=html.match(/<p id="([^"]+)" class="form-guidance">/)?.[1];assert.ok(id,lang);assert.ok(html.includes(copy[4]),lang);assert.equal((html.match(new RegExp('aria-describedby="'+id+'"','g'))||[]).length,2,lang);
  const demo=renderToStaticMarkup(React.createElement(Component,{lang,label:'Category',value:'puzzle',onChange:()=>{},proposalLabel:'Propose',showProposalLimitation:true}));assert.equal(demo.includes(copy[4]),false,lang);
 }
});

test('fictional admin description preview shows exactly the submitted languages as escaped text',()=>{
 const Component=loadComponent('studio-description-review-draft'),labels=require('../data/studio-submission-details-fields.json'),hostile='<img src=x onerror=alert(1)>\nSecond line';
 for(const lang of Object.keys(labels)){
  const descriptions=lang==='en'?{en:hostile}:{en:hostile,[lang]:'Local text'},html=renderToStaticMarkup(React.createElement(Component,{lang,descriptions}));
  assert.match(html,/lang="en" dir="auto"/);assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));assert.equal(html.includes('<img'),false);assert.equal((html.match(/<dd /g)||[]).length,lang==='en'?1:2);if(lang!=='en')assert.ok(html.includes(`lang="${lang}" dir="auto"`),lang);
 }
 for(const descriptions of [{},{vi:'text'},{en:'text',fr:'f',vi:'v'},{en:'text',xx:'x'},{en:' '},{en:'x'.repeat(3001)}])assert.equal(renderToStaticMarkup(React.createElement(Component,{lang:'en',descriptions})), '');
});

test('fictional admin language selector has copy for every supported language',()=>{
 const labels=require('../data/studio-review-language-draft.json'),{LANGUAGES}=require('../lib/studio-submission-content');
 assert.deepEqual(Object.keys(labels).sort(),[...LANGUAGES].sort());for(const label of Object.values(labels))assert.ok(typeof label==='string'&&label.trim());
});
test('both draft category name fields expose translated raw Unicode code-point limits',()=>{
 const limits=require('../data/studio-category-name-limit.json'),labels=require('../data/studio-submission-details-fields.json'),Submission=loadComponent(),Review=loadComponent('studio-category-review-draft'),fn=()=>{};
 assert.deepEqual(Object.keys(limits).sort(),Object.keys(labels).sort());
 for(const lang of Object.keys(labels)){
  assert.ok(limits[lang].includes('100'),lang);
  const submission=renderToStaticMarkup(React.createElement(Submission,{lang,category:'__proposal__',onCategoryChange:fn,proposal:'😀'.repeat(100),onProposalChange:fn,drafts:{en:'English'},onDraftChange:fn}));
  assert.match(submission,/maxLength="400"[^>]*name="category-proposal"/);assert.ok(submission.includes(limits[lang]));assert.doesNotMatch(submission,/aria-invalid="true"/);
  const invalid=renderToStaticMarkup(React.createElement(Submission,{lang,category:'__proposal__',onCategoryChange:fn,proposal:'x'.repeat(101),onProposalChange:fn,drafts:{en:'English'},onDraftChange:fn}));assert.match(invalid,/aria-invalid="true"/);
  const review=renderToStaticMarkup(React.createElement(Review,{lang,proposedName:'Word games',reservedSlugs:[],onDecision:fn}));assert.match(review,/maxLength="400"[^>]*name="review-category-name"/);assert.ok(review.includes(limits[lang]));
 }
});
