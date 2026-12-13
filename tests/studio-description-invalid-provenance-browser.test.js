'use strict';
// Only for a separately built fictional catalog with intentionally bad marker.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_INVALID_PROVENANCE_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('catalog does not present contradictory English provenance as a valid translation',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;try{
  context=await browser.newContext({viewport:{width:390,height:844}});let external=0;await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin.origin)return r.continue();external++;return r.abort()});const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','en'));await page.goto(origin.origin+'/');
  await page.locator('input[type=search]').fill('Fictional Provenance Zebra');await page.getByRole('button',{name:'Fictional Provenance Zebra'}).click();const dialog=page.getByRole('dialog'),description=dialog.locator('.game-info > p').last();await dialog.getByText('Fictional source text',{exact:true}).waitFor();assert.equal(await dialog.getByText('Contradictory English text',{exact:true}).count(),0);assert.equal(await description.getAttribute('lang'),null);assert.equal(await dialog.locator('.translation-notice').count(),1);
  await page.locator('header select').selectOption('fr');await dialog.getByText('Description française fictive',{exact:true}).waitFor();assert.equal(await description.getAttribute('lang'),'fr');assert.equal(await dialog.locator('.translation-notice').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.equal(external,0);
 }finally{await context?.close();await browser.close()}
});
