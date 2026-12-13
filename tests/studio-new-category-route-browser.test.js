'use strict';
// Only for a separately generated, fictional local catalog. External traffic is blocked.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_SYNTHETIC_CATEGORY_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('fictional new category has a route and retains its tagged descriptions',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','fr'));await page.goto(origin.origin+'/fictional-word-games-test/');
  await page.getByRole('heading',{name:'Fictional Word Games Test'}).first().waitFor();await page.getByRole('button',{name:'Fictional Game Zebra'}).click();const dialog=page.getByRole('dialog');await dialog.getByText('Description française fictive',{exact:true}).waitFor();assert.equal(await dialog.locator('.game-info > p').last().getAttribute('lang'),'fr');assert.equal(await dialog.locator('.translation-notice').count(),0);
  await page.locator('header select').selectOption('en');await dialog.getByText('English fictional description',{exact:true}).waitFor();assert.equal(await dialog.locator('.translation-notice').count(),0);await page.locator('header select').selectOption('vi');await dialog.getByText('English fictional description',{exact:true}).waitFor();assert.equal(await dialog.locator('.translation-notice').count(),1);assert.equal(await dialog.locator('.game-info > p').last().getAttribute('lang'),'en');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }finally{await context?.close();await browser.close()}
});
