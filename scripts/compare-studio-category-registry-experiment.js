'use strict';
// Offline tool only. Caller supplies local files and both SHA observations.
// This never connects to GitHub/Supabase, changes files, or imports categories.
const fs=require('node:fs');
const {TextDecoder}=require('node:util');
const {compareCategoryRegistryExperiment:compare}=require('../lib/studio-category-registry-comparison-experiment');
function text(path,max){
 const stat=fs.lstatSync(path);if(!stat.isFile()||stat.size>max)throw Error('Invalid input');
 const bytes=fs.readFileSync(path);if(bytes.length>max)throw Error('Invalid input');const value=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(value.includes('\0'))throw Error('Invalid input');return value;
}
try{
 const args=process.argv.slice(2);if(args.length!==5)throw Error('Invalid input');
 const [categories,translations,registry,catalogSha,observedMainSha]=args;
 const result=compare({catalogSha,observedMainSha,categoriesText:text(categories,200000),translationsText:text(translations,2000000),registryKeys:JSON.parse(text(registry,8000000))});
 console.log(JSON.stringify({notice:'Offline observation only; not evidence, an import plan, or authorization to publish.',...result},null,2));
}catch{console.error('Comparison unavailable. Supply valid local category, translation and registry JSON files followed by matching lowercase commit SHAs. No changes were made.');process.exitCode=1}
