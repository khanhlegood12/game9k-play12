'use strict';
// Fictional intercepted traffic only. No live Supabase requests or writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'fictional@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'});
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('Studio game draft warns on reload and voluntary sign-out without blocking account changes',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,logouts=0,writes=0;
 try{
  context=await browser.newContext({viewport:{width:320,height:844}});await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user:user(uid)}});
   if(u.pathname==='/auth/v1/logout'){logouts++;return route.fulfill({status:204,headers,body:''})}
   if(u.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,json:false});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('fictional@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),inputs=form.locator('input');await inputs.first().waitFor();
  const beforeUnload=()=>page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});assert.equal(await beforeUnload(),false);
  const profile=page.locator('form.studio-profile-form');await profile.locator('input').first().fill('Profile draft');
  let profilePrompt;page.once('dialog',d=>{profilePrompt=d.message();return d.dismiss()});await page.locator('footer a[href="/account/"]').click();assert.equal(profilePrompt,require('../data/studio-navigation-confirm.json').vi);assert.equal(await profile.locator('input').first().inputValue(),'Profile draft');await profile.locator('input').first().fill('');
  // A proposal draft is independent of the game and profile forms.
  const proposal=page.locator('form.funding-proposal-form');await proposal.locator('input').fill('Draft version');
  await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  let proposalPrompt;page.once('dialog',d=>{proposalPrompt=d.message();return d.dismiss()});await page.getByRole('link',{name:require('../data/studio-profile-translations.json').vi[23],exact:true}).click();assert.equal(proposalPrompt,require('../data/studio-profile-leave-confirm.json').vi);assert.equal(await proposal.locator('input').inputValue(),'Draft version');
  page.once('dialog',d=>{proposalPrompt=d.message();return d.dismiss()});await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert.equal(proposalPrompt,require('../data/studio-game-signout-confirm.json').vi);assert.equal(logouts,0);
  page.once('dialog',d=>{proposalPrompt=d.message();return d.dismiss()});await page.locator('footer a[href="/account/"]').click();assert.equal(proposalPrompt,require('../data/studio-navigation-confirm.json').vi);
  await proposal.locator('input').fill('');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});
  await form.locator('select').selectOption('arcade');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  await form.locator('select').selectOption('puzzle');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});
  await inputs.nth(1).fill('Private game draft');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  let unload;page.once('dialog',d=>{unload=d.type();return d.dismiss()});await assert.rejects(page.reload({waitUntil:'commit',timeout:1500}),/Timeout/);assert.equal(unload,'beforeunload');assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
  // The directory is a client-side navigation: beforeunload alone cannot protect the game draft.
  for(const [lang,expected] of Object.entries(require('../data/studio-profile-leave-confirm.json'))){
   await page.locator('header select').selectOption(lang);let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.getByRole('link',{name:require('../data/studio-profile-translations.json')[lang][23],exact:true}).click();assert.equal(message,expected);assert.equal(new URL(page.url()).pathname,'/studio/');assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
  }
  // Shared logo and footer are Next links, so they need an explicit guard.
  for(const [lang,expected] of Object.entries(require('../data/studio-navigation-confirm.json'))){
   await page.locator('header select').selectOption(lang);let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.locator('header a.brand').click();assert.equal(message,expected);assert.equal(new URL(page.url()).pathname,'/studio/');assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
   page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.locator('footer a[href="/account/"]').click();assert.equal(message,expected);assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
  }
  // Opening a link in a new tab does not discard this tab's draft.
  let modifiedPrompt=false;const modifiedDialog=d=>{modifiedPrompt=true;return d.dismiss()};page.on('dialog',modifiedDialog);const popupPromise=context.waitForEvent('page');await page.locator('footer a[href="/account/"]').click({modifiers:['Control']});const popup=await popupPromise;await popup.close();page.off('dialog',modifiedDialog);assert.equal(modifiedPrompt,false);assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
  // Re-selecting Studio does not leave the page or prompt.
  let samePagePrompt=false;const sameDialog=d=>{samePagePrompt=true;return d.dismiss()};page.on('dialog',sameDialog);await page.locator('footer a[href="/studio/"]').click();await page.waitForTimeout(200);page.off('dialog',sameDialog);assert.equal(samePagePrompt,false);assert.equal(await inputs.nth(1).inputValue(),'Private game draft');
  for(const [lang,expected] of Object.entries(require('../data/studio-game-signout-confirm.json'))){
   await page.locator('header select').selectOption(lang);let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.getByRole('button',{name:require('../data/account-translations.json')[lang][4],exact:true}).click();assert.equal(message,expected);assert.equal(logouts,0);assert.equal(writes,0);assert.equal(await inputs.nth(1).inputValue(),'Private game draft');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang);
  }
  await page.locator('header select').selectOption('vi');
  // Both drafts belong to the old account; external auth changes cannot safely be delayed.
  await proposal.locator('input').fill('Old account proposal');
  await page.evaluate(value=>{const c=new BroadcastChannel('sb-project-auth-token');c.postMessage({event:'SIGNED_IN',session:{user:value}});c.close()},user(other));
  await page.getByText('Chưa có hồ sơ.',{exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name="titolo"]')?.value==='');
  await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});assert.equal(await inputs.nth(1).inputValue(),'');assert.equal(await proposal.locator('input').inputValue(),'');
  let prompted=false;page.on('dialog',d=>{prompted=true;return d.dismiss()});await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();assert.equal(prompted,false);assert.equal(logouts,1);assert.equal(writes,0);
  // No stale guard survives sign-out. A later confirmed leave actually navigates.
  await page.locator('footer a[href="/account/"]').click();await page.waitForURL('**/account/');assert.equal(prompted,false);await page.locator('footer a[href="/studio/"]').click();await page.waitForURL('**/studio/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('fictional@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.locator('form.studio-form input[name="titolo"]').fill('Leaving draft');
  page.removeAllListeners('dialog');let accepted=0;page.once('dialog',d=>{accepted++;return d.accept()});await page.locator('footer a[href="/account/"]').click();await page.waitForURL('**/account/');assert.equal(accepted,1);

 }finally{await context?.close();await browser.close()}
});

test('pending game submission locks fields until the response, then clears only its submitted draft',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held,started,writes=0;const sent=new Promise(resolve=>{started=resolve});
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user:user(uid)}});
   if(u.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes++;held=route;started();return}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,json:false});
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:[{id:'33333333-3333-4333-8333-333333333333',user_id:uid,name:'Studio',description:'',website:null,status:'draft',revision:'44444444-4444-4444-8444-444444444444',reason:null,updated_at:'2026-01-01T00:00:00Z'}]});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,json:[]});return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('fictional@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),inputs=form.locator('input');await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio');assert.equal(await inputs.nth(0).getAttribute('readonly'),'');await inputs.nth(1).fill('Submitted game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/image');await form.locator('textarea').fill('Description');await form.locator('select').selectOption('arcade');await form.getByRole('button',{name:'Gửi chờ duyệt'}).click();await sent;
  for(const [lang,copy] of Object.entries(require('../data/studio-submission-pending.json'))){await page.locator('header select').selectOption(lang);const status=form.getByRole('status');await status.filter({hasText:copy.game}).waitFor();assert.match(await status.getAttribute('class'),/studio-message--info/)}await page.locator('header select').selectOption('vi');
  for(let i=0;i<4;i++)assert.equal(await inputs.nth(i).isDisabled(),true);assert.equal(await form.locator('textarea').isDisabled(),true);assert.equal(await form.locator('select').isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Đăng xuất',exact:true}).isDisabled(),true);assert.equal(writes,1);
  await held.fulfill({status:201,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:''});await page.getByText('Đã gửi hồ sơ chờ admin duyệt.').waitFor();await page.waitForFunction(()=>!document.querySelector('form.studio-form input[name="titolo"]').disabled);assert.equal(await inputs.nth(1).inputValue(),'');assert.equal(await form.locator('select').inputValue(),'puzzle');assert.equal(writes,1);
 }finally{await held?.abort().catch(()=>{});await context?.close();await browser.close()}
});
