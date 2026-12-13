'use strict';
// Local UI test; no real accounts or non-local requests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.GAMEHUB_DEMO_TEST_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
test('fictional profile, settings, game statuses and reviews stay in memory',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const url=new URL(endpoint);assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/');assert.ok(url.port);assert.equal(url.search,'');assert.equal(url.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});const external=[];await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===url.origin)return route.continue();external.push(u.origin);return route.abort()});
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(url.origin+'/gamehub-profile-demo/');
  await page.getByText('Bản thử nghiệm', {exact:false}).first().waitFor();await page.getByRole('button',{name:'Cài đặt hồ sơ'}).click();await page.getByLabel('Tên hiển thị').fill('Tên mẫu');await page.getByLabel('Tên người dùng').fill('sample-parent');await page.getByLabel('Vai trò tự khai').selectOption('parent');await page.getByLabel('Hiển thị hồ sơ').selectOption('private');await page.getByRole('button',{name:'Lưu mẫu'}).click();await page.getByText('Đã cập nhật bản mẫu trong phiên này.').waitFor();await page.getByRole('button',{name:'Trở về hồ sơ'}).click();await page.getByRole('heading',{name:'Tên mẫu'}).waitFor();await page.getByText(/Phụ huynh.*Riêng tư/).waitFor();
  await page.getByRole('button',{name:'Thêm hoặc sửa game'}).click();await page.getByLabel('Tìm trong tất cả game').fill('Cute Tiles Mahjong');await page.locator('.hub-form select').nth(0).selectOption({label:'Cute Tiles Mahjong'});await page.locator('.hub-form select').nth(1).selectOption('playing');await page.locator('.hub-form select').nth(2).selectOption('5');await page.getByLabel('Nhận xét (không bắt buộc)').fill('Ví dụ');await page.getByRole('button',{name:'Lưu mẫu'}).click();await page.getByRole('button',{name:'Đánh giá (1)'}).click();await page.getByText('Ví dụ',{exact:true}).waitFor();await page.getByRole('heading',{name:'Cute Tiles Mahjong'}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.reload();await page.getByRole('heading',{name:'Sample Player'}).waitFor();await page.getByRole('button',{name:'Đánh giá (0)'}).waitFor();assert.equal(await page.getByText('Ví dụ',{exact:true}).count(),0);
  // External image requests, if any, were aborted rather than transmitted.
  assert.ok(external.every(x=>x.startsWith('https://')));
 }finally{await context?.close();await browser.close()}
});
