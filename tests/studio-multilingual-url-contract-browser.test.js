'use strict';
// No network: compares accepted sample URLs with browser WHATWG parsing.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{isMultilingualUrlContractExperiment:validate}=require('../lib/studio-multilingual-url-contract-experiment');
const executable=process.env.FAMILY_TEST_CHROMIUM;
test('accepted candidate samples parse as credential-free HTTPS in Chromium',{skip:!executable,timeout:30000},async()=>{
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;try{
  context=await browser.newContext();let requests=0;await context.route('**/*',r=>{requests++;return r.abort()});const page=await context.newPage();
  const games=require('../scripts/catalog-maintenance').extractGames(fs.readFileSync('index.html','utf8')),samples=games.flatMap(g=>[g.url,g.img]);
  for(let i=1;i<128;i++)samples.push(`https://example.com/${String.fromCharCode(i)}x`);samples.push('https://example.com:00001/a','https://a-b.example.invalid?x=abc#fragment');
  const accepted=samples.filter(validate),results=await page.evaluate(values=>values.map(value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}),accepted);
  assert.ok(accepted.length>0);assert.ok(results.every(Boolean));assert.equal(requests,0);
 }finally{await context?.close();await browser.close()}
});
