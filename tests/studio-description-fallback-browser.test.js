'use strict';
// Optional isolated server containing only a fictional generated catalog entry.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_SYNTHETIC_CATALOG_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('fictional English source and French description fall back with explicit language metadata',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/');
  await page.locator('input[type=search]').fill('Fictional Game Zebra');await page.getByRole('button',{name:'Fictional Game Zebra'}).click();const dialog=page.getByRole('dialog');const description=dialog.locator('.game-info > p').last();await dialog.getByText('English fictional description',{exact:true}).waitFor();assert.equal(await description.getAttribute('lang'),'en');assert.equal(await description.getAttribute('dir'),'auto');assert.equal(await dialog.locator('.translation-notice').count(),1);
  await page.locator('header select').selectOption('fr');await dialog.getByText('Description française fictive',{exact:true}).waitFor();assert.equal(await description.getAttribute('lang'),'fr');assert.equal(await dialog.locator('.translation-notice').count(),0);
  await page.locator('header select').selectOption('ar');await dialog.getByText('English fictional description',{exact:true}).waitFor();assert.equal(await description.getAttribute('lang'),'en');assert.equal(await description.evaluate(e=>getComputedStyle(e).direction),'ltr');assert.equal(await dialog.locator('.translation-notice').count(),1);
  await page.locator('header select').selectOption('en');assert.equal(await description.getAttribute('lang'),'en');assert.equal(await dialog.locator('.translation-notice').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }finally{await context?.close();await browser.close()}
});
