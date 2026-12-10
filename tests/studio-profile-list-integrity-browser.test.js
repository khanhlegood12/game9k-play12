'use strict';
// All external requests use fictional intercepted data.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('duplicate profile owners across fetched batches fail closed and recover',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0,invalid=true;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
  if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
  if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
  if(u.pathname==='/rest/v1/game9k_studio_profiles'){reads++;const row=i=>({id:'profile-'+i,user_id:'owner-'+i,revision:'rev-'+i,name:'Studio '+i,description:'Description',website:null,status:'pending',reason:null,updated_at:'2026-01-01T00:00:00Z'});if(!invalid)return json([row(0)]);const offset=Number(u.searchParams.get('offset')||0);return json(offset===0?Array.from({length:500},(_,i)=>row(i)):[{...row(500),user_id:'owner-0'}])}
  if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions')return json([]);if(req.method()!=='GET')writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
 });
 const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Quản lý studio',exact:true})});await panel.getByText('Không tải được hồ sơ studio:',{exact:false}).waitFor();assert.equal(await panel.locator('article').count(),0);invalid=false;await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await panel.getByRole('heading',{name:'Studio 0',exact:true}).waitFor();assert.equal(await panel.locator('article').count(),1);assert.ok(reads>=3);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
