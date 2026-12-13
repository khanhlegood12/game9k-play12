'use strict';
// All network traffic is intercepted; no real users, games, or review actions.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('admin sees the publication language limitation and text direction before review',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());
  await context.route('https://project.invalid/**',r=>{const req=r.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=x=>r.fulfill({status:200,headers,json:x});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions')return json([{id:'fictional-one',studio_name:'Studio A',titolo:'Game A',url:'https://example.invalid/a',img:'https://example.invalid/i',desc:'وصف تجريبي\nفقرة ثانية',categoria:'puzzle',status:'pending',pr_url:null},{id:'fictional-two',studio_name:'Studio B',titolo:'Game B',url:'https://example.invalid/b',img:'https://example.invalid/i',desc:'English sample\nSecond line',categoria:'arcade',status:'pr_open',pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/42'}]);
   if(!['GET','HEAD'].includes(req.method()))writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return r.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const pending=page.locator('[data-admin-submission="fictional-one"]'),pr=page.locator('[data-admin-submission="fictional-two"]');await pending.waitFor();await pr.waitFor();
  for(const [card,text,dir] of [[pending,'وصف تجريبي\nفقرة ثانية','rtl'],[pr,'English sample\nSecond line','ltr']]){const paragraph=card.locator('p').filter({hasText:text.split('\n')[0]});assert.equal(await paragraph.textContent(),text);assert.equal(await paragraph.getAttribute('dir'),'auto');assert.equal(await paragraph.evaluate(e=>getComputedStyle(e).direction),dir);assert.equal(await paragraph.evaluate(e=>getComputedStyle(e).whiteSpace),'pre-wrap')}
  for(const [lang,copy] of Object.entries(require('../data/studio-description-limitation.json'))){await page.locator('header select').selectOption(lang);const notices=page.getByText(copy,{exact:true});assert.equal(await notices.count(),2,lang);assert.equal(await notices.nth(0).isVisible(),true,lang);assert.equal(await notices.nth(1).isVisible(),true,lang);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang);assert.equal(writes,0)}
 }finally{await context?.close();await browser.close()}
});
