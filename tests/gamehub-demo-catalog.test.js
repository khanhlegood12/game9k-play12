'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{extractGames}=require('../scripts/catalog-maintenance'),{buildGamehubDemoCatalog:build}=require('../lib/gamehub-demo-catalog');
const game={titolo:' Example ',url:'https://game.example/a?x=1',img:'https://image.example/a.png'};
test('catalog keeps exact URLs and rejects conflicting metadata rather than silently replacing games',()=>{
 assert.deepEqual(build([game,{...game,titolo:'Example'}]),[{...game,titolo:'Example'}]);assert.equal(build([game,{...game,url:'https://game.example/a?x=2'}]).length,2);
 for(const entries of [[],[game,{...game,titolo:'Other'}],[game,{...game,img:'https://image.example/b.png'}],[{...game,url:'javascript:alert(1)'}],[{...game,img:'https://user:password@image.example/a'}],[{...game,titolo:'Hello\nWorld'}]])assert.throws(()=>build(entries));
});
test('demo catalog covers every checked-in homepage and category entry without IGDB',()=>{
 const files=['index.html',...fs.readdirSync('src').filter(x=>x.endsWith('.html')).sort().map(x=>'src/'+x)];const source=files.flatMap(f=>{const games=extractGames(fs.readFileSync(f,'utf8'));assert.ok(games.length,f);return games});const catalog=build(source);assert.deepEqual(new Set(catalog.map(g=>g.url)),new Set(source.map(g=>g.url)));assert.ok(catalog.length>444);assert.ok(catalog.some(g=>g.titolo==='Cute Tiles Mahjong'));assert.ok(catalog.every(g=>Object.keys(g).sort().join(',')==='img,titolo,url'));
});
