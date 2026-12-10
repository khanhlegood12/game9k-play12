'use strict';
// Optional local Next/browser test; all Supabase and PR operations are intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',sha='a'.repeat(40);
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('uncertain PR operations prompt inspection and clear stale merge head',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let syncs=0,merges=0,creates=0;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('**/api/admin/manage-pr/',route=>{const body=route.request().postDataJSON();assert.equal(body.expectedUrl,'https://github.com/khanhlegood2/giochi-playcombo/pull/42');if(body.action==='sync'){syncs++;const url='https://github.com/khanhlegood2/giochi-playcombo/pull/'+(syncs===1?'43':'42');return route.fulfill({status:200,json:{status:'pr_open',sha,url,...(syncs===2?{}:{commentFailed:false})}})}assert.equal(body.action,'merge');assert.equal(body.sha,sha);merges++;return route.fulfill({status:502,json:{error:'fictional response loss'}})});
  await context.route('**/api/admin/create-pr/',route=>{creates++;return route.fulfill({status:502,json:{error:'fictional response loss'}})});
  await context.route('https://project.invalid/**',route=>{
   const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'true'});
   if((u.pathname==='/rest/v1/game9k_submissions'||u.pathname==='/rest/v1/rpc/game9k_admin_submissions'))return route.fulfill({status:200,headers,json:[{id:'a-item',studio_name:'Studio A',titolo:'PR game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pr_open',pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/42',created_at:'2026-01-01T00:00:00Z'},{id:'b-item',studio_name:'Studio B',titolo:'Pending game',url:'https://example.invalid/b',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pending',pr_url:null,created_at:'2026-01-01T00:00:00Z'}]});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();page.on('dialog',dialog=>dialog.accept());await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('heading',{name:'PR game · Studio A'}).waitFor();
  const card=page.locator('article.studio-card').filter({has:page.getByRole('heading',{name:'PR game · Studio A'})});const sync=card.getByRole('button',{name:'Cập nhật trạng thái PR'}),merge=card.getByRole('button',{name:'Đồng ý Merge PR'});
  await sync.click();await page.getByText('Không xác định được kết quả thao tác.',{exact:false}).waitFor();assert.equal(await merge.isDisabled(),true);assert.equal(syncs,1);await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Cập nhật trạng thái PR')&&!b.disabled));
  await Promise.all([page.waitForResponse(r=>r.url().includes('/api/admin/manage-pr/')&&r.status()===200),sync.click()]);await page.getByText('Không xác định được kết quả thao tác.',{exact:false}).waitFor();assert.equal(await merge.isDisabled(),true);assert.equal(syncs,2);await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Cập nhật trạng thái PR')&&!b.disabled));
  await sync.click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Đồng ý Merge PR')&&!b.disabled));await merge.click();await page.getByText('Không xác định được kết quả thao tác.',{exact:false}).waitFor();assert.equal(await merge.isDisabled(),true);assert.equal(syncs,3);assert.equal(merges,1);assert.equal(await page.getByText('PR đã được merge trên GitHub.',{exact:false}).count(),0);
  const pending=page.locator('article.studio-card').filter({has:page.getByRole('heading',{name:'Pending game · Studio B'})});await pending.getByRole('button',{name:'Tạo PR duyệt xuất bản'}).click();await page.getByText('Không xác định được kết quả thao tác.',{exact:false}).waitFor();assert.equal(creates,1);assert.equal(merges,1);
 }finally{await context?.close();await browser.close()}
});
