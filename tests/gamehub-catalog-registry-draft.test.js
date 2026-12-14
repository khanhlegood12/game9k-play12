'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{extractGames}=require('../scripts/catalog-maintenance'),{validateRegistryTransition:transition,compareLocalCatalog:compare}=require('../lib/gamehub-catalog-registry-draft');
const id='11111111-1111-4111-8111-111111111111',id2='22222222-2222-4222-8222-222222222222',old='https://game.example/old?partner=1',newUrl='https://game.example/new?partner=1';
const game=url=>({url,titolo:'Sample',img:'https://img.example/a.png'}),oldRegistry=[{id,primaryUrl:old,aliases:[]}];
test('approved URL changes preserve game identity and every historical alias',async()=>{
 const next=[{id,primaryUrl:newUrl,aliases:[old]}];assert.equal(transition(oldRegistry,next),true);const plan=await compare({sourceGames:[game(newUrl),game(old)],registry:next,cryptoApi:crypto.webcrypto});assert.equal(plan.records.length,1);assert.equal(plan.records[0].id,id);assert.equal(plan.records[0].presentKeys.length,2);assert.equal(plan.unmapped.length,0);assert.match(plan.records[0].primaryKey,/^[a-f0-9]{64}$/);assert.ok(Object.isFrozen(plan.records[0].aliasKeys));
});
test('rejects deletion, alias removal or reassignment, duplicate IDs and ambiguous URLs',()=>{
 for(const next of [[],[{id,primaryUrl:newUrl,aliases:[]}],[{id,primaryUrl:newUrl,aliases:[]},{id:id2,primaryUrl:old,aliases:[]}],[{id,primaryUrl:old,aliases:[]},{id,primaryUrl:newUrl,aliases:[]}],[{id,primaryUrl:old,aliases:[old]}],[{id:'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',primaryUrl:old,aliases:[]}]])assert.throws(()=>transition(oldRegistry,next));
});
test('unknown games are reported but not invented, written, or automatically merged',async()=>{
 const plan=await compare({sourceGames:[game(old),game(newUrl)],registry:oldRegistry,cryptoApi:crypto.webcrypto});assert.equal(plan.records[0].presentKeys.length,1);assert.equal(plan.unmapped.length,1);assert.equal(plan.unmapped[0].url,newUrl);assert.match(plan.unmapped[0].key,/^[a-f0-9]{64}$/);assert.equal(transition(oldRegistry,[...oldRegistry,{id:id2,primaryUrl:newUrl,aliases:[]}]),true);
});
test('any digest collision between distinct URLs fails closed',async()=>{
 const fake={subtle:{digest:async()=>new Uint8Array(32).buffer}};await assert.rejects(compare({sourceGames:[game(newUrl)],registry:oldRegistry,cryptoApi:fake}),/collision/);
});
test('compares all checked-in local catalogs offline, without depending on IGDB',{timeout:30000},async()=>{
 const paths=['index.html',...fs.readdirSync('src').filter(x=>x.endsWith('.html')).sort().map(x=>'src/'+x)],games=paths.flatMap(f=>extractGames(fs.readFileSync(f,'utf8'))),plan=await compare({sourceGames:games,registry:[],cryptoApi:crypto.webcrypto});assert.equal(plan.unmapped.length,new Set(games.map(g=>g.url)).size);assert.ok(plan.unmapped.length>5000);assert.equal(plan.records.length,0);assert.ok(plan.unmapped.every(g=>/^[a-f0-9]{64}$/.test(g.key)));
});
