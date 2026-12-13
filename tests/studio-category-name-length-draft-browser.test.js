'use strict';
// Fictional development-only demo; all external requests and writes blocked.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_DETAILS_DEMO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('proposal and review inputs enforce the SQL code-point limit without truncating valid emoji',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,external=0,writes=0;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes++;return r.abort()}if(new URL(r.request().url()).origin===origin.origin)return r.continue();external++;return r.abort()});
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','en'));await page.goto(origin.origin+'/studio-submission-demo/');
  const form=page.locator('form.studio-form').first(),language=page.locator('label.language select');await form.locator('[name=category]').selectOption('__proposal__');const proposal=form.locator('[name=category-proposal]');await form.locator('[name=description-en]').fill('English description');
  assert.equal(await proposal.getAttribute('maxlength'),'400');assert.equal(await proposal.getAttribute('dir'),'auto');
  await proposal.fill('😀'.repeat(100));assert.equal(await proposal.inputValue(),'😀'.repeat(100));assert.equal(await proposal.evaluate(e=>e.validity.valid),true);assert.equal(await proposal.getAttribute('aria-invalid'),null);
  await proposal.fill('😀'.repeat(101));assert.equal(await proposal.inputValue(),'😀'.repeat(101));assert.equal(await proposal.evaluate(e=>e.validity.customError),true);
  await proposal.fill('x'.repeat(101));assert.equal(await proposal.inputValue(),'x'.repeat(101));assert.equal(await proposal.evaluate(e=>e.validity.customError),true);assert.equal(await proposal.getAttribute('aria-invalid'),'true');assert.equal(await proposal.evaluate(e=>e.validationMessage),require('../data/studio-category-name-limit.json').en);
  let ids=(await proposal.getAttribute('aria-describedby')).split(' ');assert.equal(ids.length,2);assert.equal(await page.locator(`[id="${ids[1]}"]`).textContent(),require('../data/studio-category-name-limit.json').en);
  await form.getByRole('button',{name:'Preview data'}).click();assert.equal(await page.locator('[data-preview-result]').count(),0);
  await language.selectOption('vi');assert.equal(await proposal.inputValue(),'x'.repeat(101));assert.equal(await proposal.evaluate(e=>e.validationMessage),require('../data/studio-category-name-limit.json').vi);assert.equal(await page.locator(`[id="${ids[1]}"]`).textContent(),require('../data/studio-category-name-limit.json').vi);
  await language.selectOption('en');await proposal.fill('😀'.repeat(100));await form.getByRole('button',{name:'Preview data'}).click();assert.equal(JSON.parse(await page.locator('[data-preview-result]').textContent()).proposal,'😀'.repeat(100));
  const review=page.locator('[data-review-simulation] form'),name=review.locator('[name=review-category-name]'),key=review.locator('[name=review-category-key]');assert.equal(await name.inputValue(),'😀'.repeat(100));assert.equal(await name.evaluate(e=>e.validity.valid),true);await key.fill('fictional-puzzles');
  await name.fill('a'.repeat(101));assert.equal(await name.evaluate(e=>e.validity.customError),true);assert.equal(await name.getAttribute('aria-invalid'),'true');await review.locator('button[type=submit]').click();assert.equal(await page.locator('[data-review-result]').count(),0);
  await page.locator('[name=review-language]').selectOption('fr');assert.equal(await name.evaluate(e=>e.validationMessage),require('../data/studio-category-name-limit.json').fr);assert.equal(await language.inputValue(),'en');
  const mixed='a'.repeat(50)+'😀'.repeat(50);await name.fill(mixed);assert.equal(await name.inputValue(),mixed);assert.equal(await name.evaluate(e=>e.validity.valid),true);assert.equal(await name.getAttribute('aria-invalid'),null);await review.locator('button[type=submit]').click();assert.equal(JSON.parse(await page.locator('[data-review-result]').textContent()).name,mixed);
  await name.fill('a'.repeat(99)+'e\u0301');assert.equal(await name.evaluate(e=>e.validity.customError),true,'combining marks count as code points');assert.equal(await page.locator('[data-review-result]').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.equal(external,0);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
