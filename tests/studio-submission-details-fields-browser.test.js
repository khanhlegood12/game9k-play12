'use strict';
// Local prototype only. Requests outside the test server are blocked.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_DETAILS_DEMO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('prototype preserves descriptions across language switches and never sends data',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,external=0,writes=0;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes++;return r.abort()}if(new URL(r.request().url()).origin===origin.origin)return r.continue();external++;return r.abort()});
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio-submission-demo/');
  const form=page.locator('form.studio-form').first(),lang=page.locator('label.language select'),category=form.locator('select[name=category]'),english=form.locator('[name=description-en]'),local=form.locator('[name=description-local]');
  assert.equal(await english.count(),1);assert.equal(await local.getAttribute('lang'),'vi');assert.equal(await english.getAttribute('required'),'');assert.equal(await local.getAttribute('required'),'');
  const search=form.locator('[name=category-search]');await search.fill('thể loại hư cấu');assert.equal(await category.inputValue(),'puzzle');assert.equal(await category.locator('option[value=__proposal__]').count(),1);await search.press('Enter');assert.equal(await page.locator('[data-preview-result]').count(),0);
  await english.fill('English draft');await local.fill('Mô tả Việt');await category.selectOption('__proposal__');await form.locator('[name=category-proposal]').fill('Word games');await search.press('Enter');assert.equal(await page.locator('[data-preview-result]').count(),0);
  await lang.selectOption('en');assert.equal(await local.count(),0);assert.equal(await english.inputValue(),'English draft');assert.equal(await form.locator('[name=category-proposal]').inputValue(),'Word games');
  await form.getByRole('button',{name:'Preview data'}).click();let result=JSON.parse(await page.locator('[data-preview-result]').textContent());assert.deepEqual(result.descriptions,{en:'English draft'});assert.equal(result.proposal,'Word games');
  const review=page.locator('form.studio-form').last();await review.locator('[name=review-category-name]').fill('Word puzzles');await review.locator('[name=review-category-key]').fill('account');await review.getByRole('button',{name:'Preview decision'}).click();await review.getByRole('alert').waitFor();assert.equal(await page.locator('[data-review-result]').count(),0);
  await review.locator('[name=review-category-key]').fill('word-puzzles');await review.getByRole('button',{name:'Preview decision'}).click();assert.deepEqual(JSON.parse(await page.locator('[data-review-result]').textContent()),{kind:'new',key:'word-puzzles',name:'Word puzzles'});
  await review.locator('[name=review-category-key]').fill('account');assert.equal(await page.locator('[data-review-result]').count(),0);await review.getByRole('button',{name:'Preview decision'}).click();await review.getByRole('alert').waitFor();assert.equal(await page.locator('[data-review-result]').count(),0);
  await review.locator('[name=review-category]').selectOption('arcade');await review.getByRole('button',{name:'Preview decision'}).click();assert.deepEqual(JSON.parse(await page.locator('[data-review-result]').textContent()),{kind:'existing',key:'arcade'});
  // A source form edit invalidates both snapshot and decision immediately.
  await english.fill('Changed English draft');assert.equal(await page.locator('[data-preview-result]').count(),0);assert.equal(await page.locator('[data-review-result]').count(),0);await english.fill('English draft');await form.getByRole('button',{name:'Preview data'}).click();assert.equal(await page.locator('[data-preview-result]').count(),1);


  await lang.selectOption('fr');assert.equal(await page.locator('[data-preview-result]').count(),0);assert.equal(await page.locator('[data-review-result]').count(),0);assert.equal(await local.getAttribute('lang'),'fr');assert.equal(await local.inputValue(),'');await local.fill('Description française');
  await lang.selectOption('vi');assert.equal(await local.inputValue(),'Mô tả Việt');await lang.selectOption('fr');assert.equal(await local.inputValue(),'Description française');await form.getByRole('button',{name:'Preview data'}).click();result=JSON.parse(await page.locator('[data-preview-result]').textContent());assert.deepEqual(result.descriptions,{en:'English draft',fr:'Description française'});
  const labels=require('../data/studio-submission-details-fields.json');for(const code of Object.keys(labels)){await lang.selectOption(code);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,code);assert.equal(await english.inputValue(),'English draft');if(code!=='en'){assert.equal(await local.getAttribute('lang'),code);assert.equal(await local.getAttribute('required'),'')}}
  await lang.selectOption('vi');await search.fill('');await category.selectOption('arcade');assert.equal(await form.locator('[name=category-proposal]').count(),0);await category.selectOption('__proposal__');assert.equal(await form.locator('[name=category-proposal]').inputValue(),'Word games');
  // Browser maxlength counts UTF-16 code units, including emoji as two.
  await lang.selectOption('en');await english.fill('😀'.repeat(1500)+'x');assert.equal((await english.inputValue()).length,3000);await form.getByRole('button',{name:'Preview data'}).click();result=JSON.parse(await page.locator('[data-preview-result]').textContent());assert.equal(result.descriptions.en,'😀'.repeat(1500));assert.equal(external,0);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
