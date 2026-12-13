'use strict';
// Offline only. Read the single `inventory` object returned by the checked-in
// SQL from stdin. This script never connects to Supabase and never applies SQL.
const fs=require('node:fs');
const path=require('node:path');
const {checkStudioReleasePreflight}=require('../lib/studio-release-preflight');
try{
 const raw=fs.readFileSync(0,'utf8');if(raw.length>128000)throw Error('Input too large');
 const inventory=JSON.parse(raw),migration=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261217000000_require_owned_studio_profile.sql'),'utf8');
 const result=checkStudioReleasePreflight(inventory,migration);process.stdout.write(JSON.stringify(result)+'\n');if(result.result!=='prerequisites_match_only')process.exitCode=1;
}catch{process.stderr.write('Could not inspect metadata; release remains blocked.\n');process.exitCode=2}
