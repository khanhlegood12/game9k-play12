'use strict';
// Optional local development test: every external request is intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict'),copy=require('../data/family-staging-consent-translations.json');
const endpoint=process.env.FAMILY_STAGING_TEST_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',version='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fictional'].join('.');
test('staging consent UI gates age and opt-in, then confirms deletion',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});let enabled=false;const calls=[],blocked=[];
  await context.route('**/*',route=>{const r=route.request(),u=new URL(r.url());if(u.origin===origin.origin)return route.continue();
   if(u.origin!=='https://abcdefghijklmnopqrst.supabase.co'){blocked.push(u.origin);return route.abort()}
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
   if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(u.pathname==='/auth/v1/user')return route.fulfill({status:200,headers,json:{id:uid,email:'test@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   const name=u.pathname.split('/').pop();calls.push(name);
   if(name==='game9k_fence_progress_consent')return route.fulfill({status:200,headers,json:[{consent_version:version,progress_epoch:enabled?epoch:null}]});
   if(name==='game9k_enable_progress'){enabled=true;return route.fulfill({status:204,headers})}
   if(name==='game9k_disable_progress'){enabled=false;return route.fulfill({status:200,headers,json:true})}
   blocked.push(u.pathname);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'fictional',user:{id:uid,email:'test@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
  await page.addInitScript(s=>{localStorage.setItem('playcombo-language','vi');localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token',JSON.stringify(s))},session);
  await page.goto(origin.origin+'/family-consent-staging/');const t=copy.vi;await page.getByRole('heading',{name:t[2]}).waitFor();await page.getByRole('button',{name:t[3]}).click();await page.getByRole('heading',{name:t[6]}).waitFor();
  const button=page.getByRole('button',{name:t[12],exact:true});assert.equal(await button.isDisabled(),true);await page.getByLabel(t[9]).fill('Example');await page.getByLabel(t[11]).check();assert.equal(await button.isDisabled(),true);await page.getByLabel(t[10]).check();await button.click();await page.getByText(t[14],{exact:true}).waitFor();
  await page.getByRole('button',{name:t[3]}).click();await page.getByRole('heading',{name:t[7]}).waitFor();assert.equal(await button.isDisabled(),true);await page.getByLabel(t[11]).check();await button.click();await page.getByText(t[14],{exact:true}).waitFor();
  assert.deepEqual(calls,['game9k_fence_progress_consent','game9k_enable_progress','game9k_fence_progress_consent','game9k_disable_progress']);assert.equal(enabled,false);
  for(const lang of ['vi','en','ar']){await page.locator('header select').selectOption(lang);await page.getByRole('heading',{name:copy[lang][2]}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang)}
  assert.deepEqual(blocked,[]);
 }finally{await context?.close();await browser.close()}
});
