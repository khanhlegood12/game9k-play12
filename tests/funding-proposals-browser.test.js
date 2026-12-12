'use strict';
// Mock HTTP transport only: never reaches Supabase or creates real funding.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',game='22222222-2222-4222-8222-222222222222',proposal='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('studio submits a version and admin reviews it before it appears in public funding',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.protocol,'http:');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,approved=false,created=false,isAdmin=false,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(isAdmin);
   if(u.pathname==='/rest/v1/game9k_submissions')return json([{id:game,studio_user_id:uid,studio_name:'Fictional Studio',titolo:'Fictional Game',url:'https://example.invalid/game',img:'https://example.invalid/image',desc:'Description',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_proposals')return json(created?[{id:proposal,submission_id:game,studio_user_id:uid,studio_name:'Fictional Studio',game_title:'Fictional Game',version:'v2',description:'Fictional version',status:approved?'approved':'pending',rejection_reason:null,created_at:'2026-01-01T00:00:00Z'}]:[]);
   if(u.pathname==='/rest/v1/rpc/game9k_submit_funding_proposal'){writes++;const p=req.postDataJSON();assert.deepEqual(p,{p_submission_id:game,p_expected_user_id:uid,p_version:'v2',p_description:'Fictional version'});created=true;return json(proposal)}
   if(u.pathname==='/rest/v1/rpc/game9k_review_funding_proposal'){writes++;const p=req.postDataJSON();assert.deepEqual(p,{p_proposal_id:proposal,p_expected_admin_id:uid,p_approve:true,p_reason:null});approved=true;return json(null)}
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json(approved?[{id:'round',game_title:'Fictional Game',studio_name:'Fictional Studio',version:'v2',description:'Fictional version',status:'open',created_at:'2026-01-01T00:00:00Z'}]:[]);
   if(u.pathname.startsWith('/rest/v1/'))return json([]);
   return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Đề xuất gọi vốn theo phiên bản'})});await panel.getByLabel('Chọn game').selectOption(game);await panel.getByLabel('Phiên bản',{exact:true}).fill('v2');await panel.getByLabel('Mô tả gọi vốn').fill('Fictional version');await panel.getByRole('button',{name:'Gửi để duyệt'}).click();await panel.locator('article').getByText('Chờ duyệt',{exact:false}).waitFor();assert.equal(writes,1);
  await page.goto(origin.origin+'/funding/');assert.equal(await page.getByRole('heading',{name:'Fictional Game · v2'}).count(),0);
  isAdmin=true;await page.goto(origin.origin+'/admin/review/');const adminPanel=page.locator('section').filter({has:page.getByRole('heading',{name:'Duyệt đề xuất gọi vốn'})});await adminPanel.getByLabel('Lý do từ chối').fill('Needs detail');page.once('dialog',d=>{assert.match(d.message(),/Fictional Game · v2/);return d.dismiss()});await adminPanel.getByRole('button',{name:'Từ chối'}).click();assert.equal(writes,1);assert.equal(await adminPanel.getByLabel('Lý do từ chối').inputValue(),'Needs detail');page.once('dialog',d=>{assert.match(d.message(),/Fictional Game · v2/);return d.dismiss()});await adminPanel.getByRole('button',{name:'Duyệt và công khai'}).click();assert.equal(writes,1);page.once('dialog',d=>d.accept());await adminPanel.getByRole('button',{name:'Duyệt và công khai'}).click();await adminPanel.getByText('Không có đề xuất chờ duyệt.').waitFor();await adminPanel.getByLabel('Lọc đề xuất').selectOption('all');await adminPanel.locator('article').getByText('Đã duyệt',{exact:false}).waitFor();assert.equal(writes,2);
  await page.goto(origin.origin+'/funding/');await page.getByRole('heading',{name:'Fictional Game · v2'}).waitFor();
 }finally{await context?.close();await browser.close()}
});

test('rejected proposal can be copied into a new draft without silently overwriting or sending',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.protocol,'http:');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_submissions')return json([{id:game,studio_user_id:uid,studio_name:'Fictional Studio',titolo:'Fictional Game',url:'https://example.invalid/game',img:'https://example.invalid/image',desc:'Description',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_proposals')return json([{id:proposal,submission_id:game,studio_user_id:uid,studio_name:'Fictional Studio',game_title:'Fictional Game',version:'v2',description:'Original proposal',status:'rejected',rejection_reason:'Clarify version',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/rpc/game9k_submit_funding_proposal'){writes++;assert.deepEqual(req.postDataJSON(),{p_submission_id:game,p_expected_user_id:uid,p_version:'v2',p_description:'Updated version'});return json(proposal)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Đề xuất gọi vốn theo phiên bản'})});const form=panel.locator('form');const description=form.getByLabel('Mô tả gọi vốn'),version=form.getByLabel('Phiên bản',{exact:true}),copy=panel.getByRole('button',{name:'Dùng làm đề xuất mới'});
  await copy.waitFor();await version.fill('draft');await description.fill('Unsent content');page.once('dialog',d=>d.dismiss());await copy.click();assert.equal(await version.inputValue(),'draft');assert.equal(await description.inputValue(),'Unsent content');assert.equal(writes,0);
  await page.evaluate(()=>{const original=window.confirm;window.confirm=()=>{window.confirm=original;const panel=[...document.querySelectorAll('section')].find(el=>el.querySelector('h2')?.textContent==='Đề xuất gọi vốn theo phiên bản'),refresh=[...panel.querySelectorAll('button')].find(b=>b.textContent==='Tải lại danh sách');if(!refresh)throw Error('Refresh missing');refresh.click();return true}});await copy.click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Tải lại danh sách'&&!b.disabled));assert.equal(await version.inputValue(),'draft');assert.equal(await description.inputValue(),'Unsent content');assert.equal(writes,0);
  page.once('dialog',d=>d.accept());await copy.click();assert.equal(await form.getByLabel('Chọn game').inputValue(),game);assert.equal(await version.inputValue(),'v2');assert.equal(await description.inputValue(),'Original proposal');assert.equal(await description.evaluate(e=>document.activeElement===e),true);assert.equal(writes,0);
  await description.fill('Updated version');await form.getByRole('button',{name:'Gửi để duyệt'}).click();await panel.getByText('Đã ghi nhận.',{exact:false}).waitFor();assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});

test('admin queue filters before eight-item pagination and retains reviewed history',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.protocol,'http:');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_proposals')return json([...Array.from({length:10},(_,i)=>({id:'reviewed-'+i,submission_id:game,studio_user_id:uid,studio_name:'Sample',game_title:'Reviewed '+i,version:'v1',description:'Sample',status:'approved',created_at:'2026-01-01T00:00:00Z'})),...Array.from({length:9},(_,i)=>({id:'pending-'+i,submission_id:game,studio_user_id:uid,studio_name:'Sample',game_title:'Pending '+i,version:'v1',description:'Sample',status:'pending',created_at:'2026-01-01T00:00:00Z'})),...Array.from({length:2},(_,i)=>({id:'rejected-'+i,submission_id:game,studio_user_id:uid,studio_name:'Sample',game_title:'Rejected '+i,version:'v1',description:'Sample',status:'rejected',rejection_reason:'Needs changes',created_at:'2026-01-01T00:00:00Z'}))]);
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions')return json([]);
   if(req.method()!=='GET')writes++;
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Duyệt đề xuất gọi vốn'})});await panel.getByRole('heading',{name:'Pending 0 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),8);assert.equal(await panel.getByText('Reviewed 0',{exact:false}).count(),0);
  await panel.getByRole('button',{name:'Sau',exact:true}).click();await panel.getByRole('heading',{name:'Pending 8 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),1);
  const filter=panel.getByLabel('Lọc đề xuất');await filter.selectOption('approved');await panel.getByRole('heading',{name:'Reviewed 0 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),8);assert.equal(await panel.getByText('Pending 0',{exact:false}).count(),0);assert.equal(await panel.getByRole('button',{name:'Duyệt và công khai'}).count(),0);await panel.getByRole('button',{name:'Sau',exact:true}).click();await panel.getByRole('heading',{name:'Reviewed 8 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),2);
  await filter.selectOption('rejected');await panel.getByRole('heading',{name:'Rejected 0 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),2);assert.equal(await panel.getByRole('button',{name:'Duyệt và công khai'}).count(),0);assert.equal(await panel.getByText('Needs changes',{exact:false}).count(),2);
  await filter.selectOption('all');await panel.getByRole('heading',{name:'Reviewed 0 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),8);assert.equal(writes,0);
  await filter.selectOption('pending');await panel.getByRole('heading',{name:'Pending 0 · v1'}).waitFor();assert.equal(writes,0);
  const search=panel.getByLabel('Tìm trong danh sách theo game, Studio hoặc phiên bản');await panel.getByRole('button',{name:'Sau',exact:true}).click();await panel.getByRole('heading',{name:'Pending 8 · v1'}).waitFor();await search.fill('  pEnDiNg 1  ');await panel.getByRole('heading',{name:'Pending 1 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),1);await search.fill('sample');assert.equal(await panel.locator('article').count(),8);await search.fill('no match');await panel.getByText('Không có đề xuất phù hợp với bộ lọc và tìm kiếm.').waitFor();await filter.selectOption('approved');await search.fill('v1');await panel.getByRole('heading',{name:'Reviewed 0 · v1'}).waitFor();assert.equal(await panel.locator('article').count(),8);await search.fill('');await filter.selectOption('pending');await panel.getByRole('heading',{name:'Pending 0 · v1'}).waitFor();assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});

test('admin can refresh the queue and a failed read disables actions on stale proposals',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.protocol,'http:');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,reads=0,writes=0,held,started;const readStarted=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_proposals'){reads++;if(reads===1)return json([]);if(reads===3){held=route;started();return}return json([{id:proposal,submission_id:game,studio_user_id:uid,studio_name:'Sample',game_title:'New Game',version:'v3',description:'Sample',status:'pending',created_at:'2026-01-01T00:00:00Z'}])}
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions')return json([]);if(req.method()!=='GET')writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Duyệt đề xuất gọi vốn'})}),refresh=panel.getByRole('button',{name:'Tải lại danh sách'});
  await panel.getByText('Không có đề xuất chờ duyệt.').waitFor();await refresh.click();await panel.getByRole('heading',{name:'New Game · v3'}).waitFor();const approve=panel.getByRole('button',{name:'Duyệt và công khai'});assert.equal(await approve.isEnabled(),true);
  await refresh.click();await readStarted;await panel.getByText('Đang tải danh sách…',{exact:false}).waitFor();await panel.getByText('Các đề xuất đang hiển thị có thể đã cũ.',{exact:false}).waitFor();assert.equal(await approve.isDisabled(),true);await held.fulfill({status:400,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:{message:'fictional failure'}});await panel.getByText('Không thể tải. Thử lại.',{exact:false}).waitFor();await panel.getByText('Các đề xuất đang hiển thị có thể đã cũ.',{exact:false}).waitFor();assert.equal(await approve.isDisabled(),true);assert.equal(writes,0);await refresh.click();await panel.getByText('Không thể tải. Thử lại.',{exact:false}).waitFor({state:'hidden'});await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Duyệt và công khai')&&!b.disabled));assert.equal(await approve.isEnabled(),true);assert.equal(reads,4);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});

test('studio sees known duplicate version and can refresh after review changes',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,rejected=false;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_submissions')return json([{id:game,studio_user_id:uid,studio_name:'Studio',titolo:'Game',url:'https://example.invalid/game',img:'https://example.invalid/image',desc:'Description',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_proposals')return json([{id:proposal,submission_id:game,studio_user_id:uid,studio_name:'Studio',game_title:'Game',version:'v1',description:'Original',status:rejected?'rejected':'pending',rejection_reason:rejected?'Revise':null,created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/rpc/game9k_submit_funding_proposal'){writes++;return json(proposal)}if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Đề xuất gọi vốn theo phiên bản'})});await panel.getByLabel('Chọn game').selectOption(game);const version=panel.getByLabel('Phiên bản',{exact:true});await version.fill(' v1 ');await panel.getByLabel('Mô tả gọi vốn').fill('Updated');const submit=panel.getByRole('button',{name:'Gửi để duyệt'});
  await panel.getByText('Phiên bản này đã có đề xuất',{exact:false}).waitFor();assert.equal(await submit.isDisabled(),true);assert.equal(await version.getAttribute('aria-invalid'),'true');assert.equal(writes,0);
  rejected=true;await panel.getByRole('button',{name:'Tải lại danh sách'}).click();await panel.locator('article').getByText('Bị từ chối',{exact:false}).waitFor();assert.equal(await submit.isEnabled(),true);assert.equal(await version.inputValue(),' v1 ');assert.equal(writes,0);
  await submit.click();await panel.getByText('Đã ghi nhận.',{exact:false}).waitFor();assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});

test('studio cannot submit against unreadable proposal or stale game lists',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.protocol,'http:');assert.equal(origin.pathname,'/');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,proposalReads=0,gameReads=0,failGame=false;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_submissions'){if(req.method()==='POST'){failGame=true;return route.fulfill({status:201,headers,body:''})}gameReads++;if(failGame){failGame=false;return route.fulfill({status:400,headers,json:{message:'offline'}})}return json([{id:game,studio_name:'Studio',titolo:'Game',url:'https://example.invalid/g',img:'https://example.invalid/i',desc:'Example',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}])}
   if(u.pathname==='/rest/v1/game9k_funding_proposals'){proposalReads++;if(proposalReads===1)return route.fulfill({status:400,headers,json:{message:'offline'}});return json([])}
   if(u.pathname==='/rest/v1/rpc/game9k_submit_funding_proposal'){writes++;return json(proposal)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Đề xuất gọi vốn theo phiên bản'})}),form=panel.locator('form'),submit=form.getByRole('button',{name:'Gửi để duyệt'});await panel.getByText('Không thể tải. Thử lại.').waitFor();await form.getByLabel('Chọn game').selectOption(game);await form.getByLabel('Phiên bản',{exact:true}).fill('v1');await form.getByLabel('Mô tả gọi vốn').fill('Draft');assert.equal(await submit.isDisabled(),true);await form.evaluate(e=>e.requestSubmit());assert.equal(writes,0);await panel.getByRole('button',{name:'Tải lại danh sách'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Gửi để duyệt'&&!b.disabled));
  const gameForm=page.locator('form.studio-form'),inputs=gameForm.locator('input');await inputs.nth(0).fill('Studio');await inputs.nth(1).fill('New game');await inputs.nth(2).fill('https://example.invalid/new');await inputs.nth(3).fill('https://example.invalid/img');await gameForm.locator('textarea').fill('Description');await gameForm.getByRole('button',{name:'Gửi chờ duyệt'}).click();await panel.getByText('Không thể xác minh danh sách game.',{exact:false}).waitFor();assert.equal(await submit.isDisabled(),true);await form.evaluate(e=>e.requestSubmit());assert.equal(writes,0);assert.equal(await form.getByLabel('Phiên bản',{exact:true}).inputValue(),'v1');
  await page.getByRole('status').filter({hasText:'Không tải được hồ sơ:'}).getByRole('button',{name:'Thử tải lại'}).click();await panel.getByText('Không thể xác minh danh sách game.',{exact:false}).waitFor({state:'detached'});await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Gửi để duyệt'&&!b.disabled));assert.equal(await submit.isEnabled(),true);assert.equal(writes,0);assert.ok(gameReads>=3);
 }finally{await context?.close();await browser.close()}
});
