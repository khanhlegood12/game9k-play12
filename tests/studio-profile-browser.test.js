'use strict';
// Optional local browser test; all Supabase responses are fictional and intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',rev='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('studio profile creation, submission and admin review use captured revisions',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});let profile=null,admin=false;const calls=[];
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',async route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}});
   if(u.pathname==='/auth/v1/user')return route.fulfill({status:200,headers,json:user});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,json:admin});
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:profile?[profile]:[]});
   if(u.pathname==='/rest/v1/rpc/game9k_save_studio_profile'){const body=req.postDataJSON();calls.push({name:'save',body});profile={id,user_id:uid,name:body.p_name,description:body.p_description,website:body.p_website,status:'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:id})}
   if(u.pathname==='/rest/v1/rpc/game9k_submit_studio_profile'){const body=req.postDataJSON();calls.push({name:'submit',body});profile.status='pending';return route.fulfill({status:204,headers})}
   if(u.pathname==='/rest/v1/rpc/game9k_review_studio_profile'){const body=req.postDataJSON();calls.push({name:'review',body});profile.status='approved';return route.fulfill({status:204,headers})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Hồ sơ studio',exact:true})});await panel.getByText('Chưa có hồ sơ.',{exact:false}).waitFor();await panel.getByText('gửi game cần đăng nhập nhưng không bắt buộc có hồ sơ được duyệt.',{exact:false}).waitFor();await panel.getByLabel('Tên studio').fill('Sample Studio');await panel.getByLabel('Mô tả studio').fill('Description');await panel.getByRole('button',{name:'Tạo hồ sơ'}).click();await panel.getByText('Đã xác nhận thao tác.',{exact:false}).waitFor();assert.equal(calls.length,1);
  page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách'}).click();await panel.getByRole('button',{name:'Gửi admin duyệt hồ sơ'}).waitFor();await panel.getByLabel('Mô tả studio').fill('Unsaved');assert.equal(await panel.getByRole('button',{name:'Gửi admin duyệt hồ sơ'}).isDisabled(),true);await panel.getByLabel('Mô tả studio').fill('Description');await panel.getByRole('button',{name:'Gửi admin duyệt hồ sơ'}).click();await panel.getByText('Đã xác nhận thao tác.',{exact:false}).waitFor();assert.equal(calls[1].body.p_revision,rev);
  admin=true;await page.goto(origin.origin+'/admin/review/');page.on('dialog',d=>d.accept());const review=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Quản lý studio',exact:true})});await review.getByRole('heading',{name:'Sample Studio'}).waitFor();await review.getByRole('button',{name:'Duyệt hồ sơ'}).click();await review.getByText('Đã xác nhận thao tác.',{exact:false}).waitFor();assert.equal(calls[2].body.p_revision,rev);assert.equal(calls[2].body.p_expected_admin_id,uid);assert.equal(calls[2].body.p_decision,'approve');await review.getByText('Phê duyệt hồ sơ chỉ quyết định việc hiển thị trong danh bạ',{exact:false}).waitFor();await review.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();const suspend=review.getByRole('button',{name:'Tạm khoá studio',exact:true});await suspend.waitFor();page.removeAllListeners('dialog');let message='';page.once('dialog',dialog=>{message=dialog.message();return dialog.dismiss()});await review.getByLabel('Lý do (bắt buộc khi từ chối hoặc tạm khoá)').fill('Example');await suspend.click();assert.match(message,/không chặn gửi game/);assert.equal(calls.length,3);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(calls.map(x=>x.name),['save','submit','review']);
 }finally{await context?.close();await browser.close()}
});

test('public studio directory pages eight at a time and renders twelve languages',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;const names=require('../data/studio-profile-directory-translations.json');
 try{context=await browser.newContext({viewport:{width:390,height:844}});let offsets=[];
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),r=route.request(),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/rest/v1/rpc/game9k_public_studio_directory'){const offset=r.postDataJSON().p_offset;offsets.push(offset);const data=Array.from({length:Math.max(0,Math.min(8,9-offset))},(_,i)=>({id:`profile-${i+offset}`,name:`Studio ${i+offset+1}`,description:'Test',website:null}));return route.fulfill({status:200,headers,json:data})}
   return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studios/');await page.getByRole('heading',{name:'Studio 8'}).waitFor();assert.equal(await page.locator('article.studio-card').count(),8);await page.getByRole('button',{name:'Sau'}).click();await page.getByRole('heading',{name:'Studio 9'}).waitFor();assert.equal(await page.locator('article.studio-card').count(),1);assert.deepEqual(offsets,[0,8]);
  for(const [lang,text] of Object.entries(names)){await page.locator('header select').selectOption(lang);await page.getByRole('heading',{name:text[0]}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang)}
 }finally{await context?.close();await browser.close()}
});

test('studio and admin see historical profile association without implying current approval',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;let admin=false,studioSelect='';
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}});
   if(u.pathname==='/auth/v1/user')return route.fulfill({status:200,headers,json:user});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,json:admin});
   if((u.pathname==='/rest/v1/game9k_submissions'||u.pathname==='/rest/v1/rpc/game9k_admin_submissions')){studioSelect=u.searchParams.get('select');return route.fulfill({status:200,headers,json:[{id:'a',studio_name:'Example',titolo:'Linked',url:'https://example.com',img:'https://example.com/a',desc:'Description',categoria:'puzzle',status:'pending',pr_url:null,studio_profile_id:id},{id:'b',studio_name:'Example',titolo:'Unlinked',url:'https://example.com',img:'https://example.com/a',desc:'Description',categoria:'puzzle',status:'pending',pr_url:null,studio_profile_id:null}]})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const linked=page.locator('article.studio-submission').filter({has:page.getByRole('heading',{name:/Linked/})});const unlinked=page.locator('article.studio-submission').filter({has:page.getByRole('heading',{name:/Unlinked/})});
  await linked.getByText('Có liên kết hồ sơ Studio được duyệt lúc gửi.',{exact:false}).waitFor();await unlinked.getByText('Không có liên kết hồ sơ được ghi nhận',{exact:false}).waitFor();assert.match(studioSelect,/studio_profile_id/);
  const copy=require('../data/studio-submission-profile-translations.json');for(const [lang,text] of Object.entries(copy)){await page.locator('header select').selectOption(lang);await linked.getByText(text[0],{exact:true}).waitFor();await unlinked.getByText(text[1],{exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang)}
  admin=true;await page.locator('header select').selectOption('vi');await page.goto(origin.origin+'/admin/review/');const card=page.locator('article.studio-card').filter({has:page.getByRole('heading',{name:/Linked/})});await card.getByText('Có liên kết hồ sơ Studio được duyệt lúc gửi.',{exact:false}).waitFor();
 }finally{await context?.close();await browser.close()}
});

test('directory does not claim there are no approved studios when a later page is empty',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url());if(u.pathname==='/rest/v1/rpc/game9k_public_studio_directory'){const offset=req.postDataJSON().p_offset;return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:offset===0?Array.from({length:8},(_,i)=>({id:`p${i}`,name:`Studio ${i}`,description:'',website:null})):[]})}return route.fulfill({status:404,json:{}})});
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studios/');await page.getByRole('heading',{name:'Studio 7'}).waitFor();await page.getByRole('button',{name:'Sau'}).click();await page.getByText('Không có studio trên trang này. Hãy quay lại trang trước.').waitFor();assert.equal(await page.getByText('Chưa có studio nào được duyệt.').count(),0);assert.equal(await page.getByRole('button',{name:'Sau'}).isDisabled(),true);await page.getByRole('button',{name:'Trước'}).click();await page.getByRole('heading',{name:'Studio 7'}).waitFor();
 }finally{await context?.close();await browser.close()}
});

test('profile history reports invalid pages and distinguishes empty later pages',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held;
 try{context=await browser.newContext({viewport:{width:390,height:844}});let reads=0,holdOffset=true;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,json:false});
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:[{id,user_id:uid,name:'Studio A',description:'',website:null,status:'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'}]});
   if(u.pathname==='/rest/v1/game9k_studio_profile_history'){reads++;const offset=Number(u.searchParams.get('offset')||0);let rows=offset?[]:Array.from({length:8},(_,i)=>({id:i+1,action:'created',actor_id:uid,reason:null,created_at:'2026-01-01T00:00:00Z'}));if(reads===1)rows[1].id=rows[0].id;if(reads===2)rows[1].reason={invalid:true};if(offset&&holdOffset){held=route;return}return route.fulfill({status:200,headers,json:rows})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Hồ sơ studio',exact:true})});const history=panel.locator('details').filter({has:page.getByText('Lịch sử duyệt hồ sơ',{exact:true})});await history.locator('summary').click();await history.getByText('Không tải được lịch sử hồ sơ.').waitFor();const secondRead=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/game9k_studio_profile_history');await history.getByRole('button',{name:'Làm mới danh sách'}).click();await secondRead;await history.getByText('Không tải được lịch sử hồ sơ.').waitFor();assert.equal(await history.locator('li').count(),0);await history.getByRole('button',{name:'Làm mới danh sách'}).click();await history.getByText('Tạo hồ sơ',{exact:true}).first().waitFor();assert.equal(await history.locator('li').count(),8);await history.getByRole('button',{name:'Sau'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('details nav span')].some(el=>el.textContent==='2'));await history.getByRole('status').filter({hasText:'…'}).waitFor();assert.equal(await history.locator('li').count(),0);assert.equal(await history.getByRole('button',{name:'Trước'}).isDisabled(),true);assert.equal(await history.getByRole('button',{name:'Sau'}).isDisabled(),true);assert.ok(held);holdOffset=false;await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[]});await history.getByText('Không có sự kiện trên trang này. Hãy quay lại trang trước.').waitFor();assert.equal(await history.getByText('Chưa có sự kiện nào được ghi lại.').count(),0);assert.equal(await history.getByRole('button',{name:'Sau'}).isDisabled(),true);await history.getByRole('button',{name:'Trước'}).click();await history.getByText('Tạo hồ sơ',{exact:true}).first().waitFor();assert.equal(await history.locator('li').count(),8);
 }finally{await context?.close();await browser.close()}
});

test('directory rejects malformed pages and recovers without rendering partial data',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,mode='bad-name';
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};if(u.pathname==='/rest/v1/rpc/game9k_public_studio_directory'){const rows=[{id:'good',name:'Good Studio',description:'Good',website:null},{id:'bad',name:'Bad Studio',description:'Test',website:'javascript:alert(1)'}];if(mode==='bad-name')rows[1].name={bad:true};if(mode==='duplicate')rows[1].id='good';return route.fulfill({status:200,headers,json:rows})}return route.fulfill({status:404,headers,json:{}})});
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studios/');const err=page.getByText('Không tải được danh sách studio.');await err.waitFor();assert.equal(await page.locator('article.studio-card').count(),0);assert.equal(await page.getByText('Chưa có studio nào được duyệt.').count(),0);assert.equal(await page.getByRole('button',{name:'Sau',exact:true}).isDisabled(),true);
  mode='duplicate';await page.getByRole('button',{name:'Thử tải lại'}).click();await err.waitFor();assert.equal(await page.locator('article.studio-card').count(),0);mode='good';await page.getByRole('button',{name:'Thử tải lại'}).click();await page.getByRole('heading',{name:'Good Studio'}).waitFor();assert.equal(await page.locator('article.studio-card').count(),2);assert.equal(await page.locator('a[href^="javascript:"]').count(),0);
 }finally{await context?.close();await browser.close()}
});

test('refresh with no stored profile clears the previously loaded profile form',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,present=true,writes=0,reads=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}});
   if(u.pathname==='/rest/v1/game9k_studio_profiles'){reads++;return route.fulfill({status:200,headers,json:present?[{id,user_id:uid,name:'Previously stored',description:'Previous description',website:'https://example.com',status:'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'}]:[]})}
   if(u.pathname==='/rest/v1/rpc/game9k_save_studio_profile'){writes++;return route.fulfill({status:200,headers,json:id})}
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section.studio-panel').filter({has:page.locator('form.studio-profile-form')});await panel.getByRole('button',{name:'Lưu thay đổi'}).waitFor();assert.equal(await panel.getByLabel('Tên studio').inputValue(),'Previously stored');assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'Previous description');
  const unloadPrevented=()=>page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  assert.equal(await unloadPrevented(),false);
  // Whitespace is not a saved difference but is still visible input that refresh can replace.
  await panel.getByLabel('Tên studio').fill('Previously stored ');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  let whitespaceWarning;page.once('dialog',d=>{whitespaceWarning=d.message();return d.dismiss()});await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();assert.equal(whitespaceWarning,require('../data/studio-profile-refresh-confirm.json').vi);
  await panel.getByLabel('Tên studio').fill('Previously stored');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});
  present=false;await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await panel.getByText('Chưa có hồ sơ.',{exact:false}).waitFor();
  assert.equal(await panel.getByLabel('Tên studio').inputValue(),'');assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'');assert.equal(await panel.getByLabel('Trang web (không bắt buộc)').inputValue(),'');assert.equal(await panel.getByRole('button',{name:'Gửi admin duyệt hồ sơ'}).count(),0);assert.equal(writes,0);
  // A new unsaved draft must survive another empty refresh.
  await panel.getByLabel('Tên studio').fill('Unsaved new draft');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});const confirmations=require('../data/studio-profile-refresh-confirm.json');await page.setViewportSize({width:320,height:844});
  // Exercise Chromium's real unload prompt as well as the synthetic event.
  let unloadDialog;page.once('dialog',d=>{unloadDialog=d.type();return d.dismiss()});await assert.rejects(page.reload({waitUntil:'commit',timeout:1500}),/Timeout/);assert.equal(unloadDialog,'beforeunload');assert.equal(await panel.getByLabel('Tên studio').inputValue(),'Unsaved new draft');
  for(const [lang,text] of Object.entries(confirmations)){
   await page.locator('header select').selectOption(lang);let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});const before=reads;
   await panel.getByRole('button',{name:require('../data/studio-profile-extra-translations.json')[lang][2],exact:true}).click();assert.equal(message,text);assert.equal(reads,before);assert.equal(await panel.getByLabel(require('../data/studio-profile-translations.json')[lang][4]).inputValue(),'Unsaved new draft');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang);
   let leave;page.once('dialog',d=>{leave=d.message();return d.dismiss()});await panel.locator('a[href="/studios/"]').click();assert.equal(leave,require('../data/studio-profile-leave-confirm.json')[lang]);assert.equal(new URL(page.url()).pathname,'/studio/');assert.equal(await panel.getByLabel(require('../data/studio-profile-translations.json')[lang][4]).inputValue(),'Unsaved new draft');
  }
  await page.locator('header select').selectOption('vi');page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await panel.getByText('Chưa có hồ sơ.',{exact:false}).waitFor();assert.equal(await panel.getByLabel('Tên studio').inputValue(),'Unsaved new draft');
  // Local edits to a previously existing row also survive disappearance.
  present=true;page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await panel.getByRole('button',{name:'Lưu thay đổi'}).waitFor();await panel.getByLabel('Mô tả studio').fill('Unsaved changed description');present=false;let warning;page.once('dialog',d=>{warning=d.message();return d.dismiss()});const before=reads;await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();assert.equal(warning,confirmations.vi);assert.equal(reads,before);assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'Unsaved changed description');page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await panel.getByText('Chưa có hồ sơ.',{exact:false}).waitFor();assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'Unsaved changed description');assert.equal(writes,0);
  let accepted;page.once('dialog',d=>{accepted=d.message();return d.accept()});await panel.locator('a[href="/studios/"]').click();await page.waitForURL('**/studios/');assert.equal(accepted,require('../data/studio-profile-leave-confirm.json').vi);
  await page.goto(origin.origin+'/studio/');await panel.getByRole('button',{name:'Tạo hồ sơ'}).waitFor();let unexpected=false;page.on('dialog',d=>{unexpected=true;return d.dismiss()});await panel.locator('a[href="/studios/"]').click();await page.waitForURL('**/studios/');assert.equal(unexpected,false);
 }finally{await context?.close();await browser.close()}
});

test('account switch discards an old profile and a delayed owner response',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});const uidB='44444444-4444-4444-8444-444444444444';let context,held,signal,oldReads=0;
 const oldRequested=new Promise(resolve=>{signal=resolve});
 const userA={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'},userB={...userA,id:uidB,email:'b@example.invalid'};
 const row={id,user_id:uid,name:'Private studio A',description:'Private draft A',website:null,status:'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'};
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user:userA}});
   if(u.pathname==='/rest/v1/game9k_studio_profiles'){
    const target=u.searchParams.get('user_id');if(target===`eq.${uid}`){oldReads++;if(oldReads===2){held=route;signal();return}return route.fulfill({status:200,headers,json:[row]})}
    if(target===`eq.${uidB}`)return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:400,headers,json:{message:'unexpected owner'}});
   }
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Hồ sơ studio',exact:true})});await panel.getByRole('button',{name:'Lưu thay đổi'}).waitFor();assert.equal(await panel.getByLabel('Tên studio').inputValue(),'Private studio A');await panel.getByLabel('Mô tả studio').fill('Private unsaved change');
  page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await oldRequested;
  await page.evaluate(user=>{const channel=new BroadcastChannel('sb-project-auth-token');channel.postMessage({event:'SIGNED_IN',session:{user}});channel.close()},userB);
  await panel.getByText('Chưa có hồ sơ.',{exact:false}).waitFor();assert.equal(await panel.getByLabel('Tên studio').inputValue(),'');assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'');
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[row]}).catch(()=>{});assert.equal(await panel.getByLabel('Tên studio').inputValue(),'');assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'');assert.equal(await panel.getByText('Private studio A',{exact:true}).count(),0);
 }finally{await held?.abort().catch(()=>{});await context?.close();await browser.close()}
});
