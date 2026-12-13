'use strict';
// Optional disposable socket-only PostgreSQL, explicitly not Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const {isCategoryNameInput}=require('../lib/studio-submission-content');
const bin=process.env.FAMILY_TEST_PG_BIN;
test('socket-only PostgreSQL C-locale control checks remain independent of local validation',{skip:!bin,timeout:60000},async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-name-locale-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async database=>{const c=new Client({host:socket,user:'postgres',database,port:5432});await c.connect();clients.push(c);return c};const c=await connect('postgres');
  // C is deterministic and always present. Do not assume a particular C1
  // classification under another server's OS, libc or locale provider.
  assert.equal((await c.query("select datctype from pg_database where datname=current_database()")).rows[0].datctype,'C');
  const values=Array.from({length:32},(_,i)=>`A${String.fromCodePoint(128+i)}B`),rows=(await c.query("select v, v ~ '[[:cntrl:]]' is_control from unnest($1::text[]) v",[values])).rows;
  assert.equal(rows.length,32);for(const row of rows)assert.equal(isCategoryNameInput(row.v),false);
  // Locale/provider-dependent server classifications are observations, not a
  // promise that every server recognizes the same characters.
  assert.ok(rows.every(row=>typeof row.is_control==='boolean'));
  t.diagnostic(`PostgreSQL C locale classified ${rows.filter(row=>row.is_control).length}/32 C1 values as controls`);
  assert.equal((await c.query("select E'A\\tB' ~ '[[:cntrl:]]' ok")).rows[0].ok,true);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
