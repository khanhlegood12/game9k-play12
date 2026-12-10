'use strict';
// Local Next server and fully intercepted fictional Supabase, as in the session tests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const userId='11111111-1111-4111-8111-111111111111',itemId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:userId,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('observation failure has a separate retry and list refresh blocks overlapping checks',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let held,start,attempts=0,checks=0,holdHistory=false,heldHistory,historyStarted;const began=new Promise(r=>start=r),historyBegan=new Promise(r=>historyStarted=r);
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',async route=>{
   const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:userId,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(u.pathname==='/rest/v1/game9k_submissions')return route.fulfill({status:200,headers,json:[{id:itemId,studio_name:'Studio A',titolo:'Merged game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'A',categoria:'puzzle',status:'pr_merged',created_at:'2026-01-01T00:00:00Z'}]});
   if(u.pathname==='/rest/v1/game9k_submission_history'&&holdHistory){heldHistory=route;historyStarted();return}
   if(u.pathname==='/rest/v1/game9k_publication_observations'){if(++attempts===1){held=route;start();return}return route.fulfill({status:200,headers,json:[]})}
   if(u.pathname==='/functions/v1/check-publication'){checks++;return route.fulfill({status:200,headers,json:{verified:true,checkedAt:'2026-01-01T00:00:00Z'}})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await began;await page.getByRole('heading',{name:'Merged game'}).waitFor();const check=page.getByRole('button',{name:'Kiểm tra xuất bản'}),reconcile=page.getByRole('button',{name:'Cập nhật trạng thái duyệt'});assert.equal(await check.isDisabled(),true);assert.equal(await reconcile.isDisabled(),true);assert.equal(checks,0);
  await held.fulfill({status:500,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:{message:'offline'}});
  await page.getByText('Không thể tải kết quả kiểm tra xuất bản đã lưu.').waitFor();assert.equal(await page.getByRole('heading',{name:'Merged game'}).count(),1);assert.equal(await check.isEnabled(),true);
  await page.clock.install();holdHistory=true;await page.getByRole('button',{name:'Thử tải lại'}).click();await historyBegan;await page.clock.fastForward(20001);await page.getByText('Không thể tải kết quả kiểm tra xuất bản đã lưu.').waitFor();assert.equal(attempts,1);assert.equal(await check.isEnabled(),true);holdHistory=false;await heldHistory.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[]}).catch(()=>{});await page.getByText('Không thể tải kết quả kiểm tra xuất bản đã lưu.').getByRole('button',{name:'Thử tải lại'}).click();await page.getByText('Không thể tải kết quả kiểm tra xuất bản đã lưu.').waitFor({state:'detached'});await check.waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.publication-check button')?.disabled);await check.click();await page.getByText('Đã xác nhận có trên production lúc',{exact:false}).waitFor();assert.equal(checks,1);assert.equal(attempts,2);
 }finally{await context?.close();await browser.close()}
});
