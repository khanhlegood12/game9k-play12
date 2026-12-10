'use strict';
// Intercepted fictional transport only, no real accounts or writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('round search filters before pagination and does not claim no results on a failed read',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,fail=false,writes=0,reads=0;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/rest/v1/game9k_funding_rounds'){reads++;if(fail)return route.fulfill({status:400,headers,json:{message:'offline'}});return json(Array.from({length:10},(_,i)=>({id:'round-'+i,studio_name:i===2?'Special Studio':'Studio',game_title:'Game '+i,version:i===3?'vThree':'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'})))}
   if(req.method()!=='GET')writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.getByRole('heading',{name:'Game 0 · v1'}).waitFor();assert.equal(await page.locator('.funding-round').count(),8);await page.getByRole('button',{name:'Sau',exact:true}).click();await page.getByRole('heading',{name:'Game 8 · v1'}).waitFor();
  const search=page.getByLabel('Tìm trong danh sách theo game, Studio hoặc phiên bản');await search.fill('  gAmE 1  ');await page.getByRole('heading',{name:'Game 1 · v1'}).waitFor();assert.equal(await page.locator('.funding-round').count(),1);await search.fill('sPeCiAl');await page.getByRole('heading',{name:'Game 2 · v1'}).waitFor();await search.fill('vthree');await page.getByRole('heading',{name:'Game 3 · vThree'}).waitFor();await search.fill('missing');await page.getByText('Không có đợt nào khớp với tìm kiếm.').waitFor();
  fail=true;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.getByText('Không tải được các đợt gọi vốn:',{exact:false}).waitFor();assert.equal(await page.getByText('Không có đợt nào khớp với tìm kiếm.').count(),0);fail=false;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.getByText('Không có đợt nào khớp với tìm kiếm.').waitFor();await search.fill('');await page.getByRole('heading',{name:'Game 0 · v1'}).waitFor();assert.equal(await page.locator('.funding-round').count(),8);assert.equal(writes,0);assert.ok(reads>=3);
 }finally{await context?.close();await browser.close()}
});
