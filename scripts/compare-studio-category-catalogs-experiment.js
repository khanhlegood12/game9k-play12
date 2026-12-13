'use strict';
// Offline local-file comparison only: no network, import, writes or authority.
const fs=require('node:fs'),{TextDecoder}=require('node:util');
const {compareCategoryCatalogsExperiment:compare}=require('../lib/studio-category-catalog-comparison-experiment');
function text(path,max){const stat=fs.lstatSync(path);if(!stat.isFile()||stat.size>max)throw Error('Invalid input');const bytes=fs.readFileSync(path);if(bytes.length>max)throw Error('Invalid input');const value=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);if(value.includes('\0'))throw Error('Invalid input');return value}
try{
 const args=process.argv.slice(2);if(args.length!==6)throw Error('Invalid input');const [oldCategories,oldLabels,oldSha,newCategories,newLabels,newSha]=args;
 const result=compare({before:{sha:oldSha,categoriesText:text(oldCategories,200000),translationsText:text(oldLabels,2000000)},after:{sha:newSha,categoriesText:text(newCategories,200000),translationsText:text(newLabels,2000000)}});
 console.log(JSON.stringify({notice:'Offline observation only; not proof of history, synchronization, or authorization to publish.',...result},null,2));
}catch{console.error('Comparison unavailable. Supply two valid local category/translation JSON pairs and their lowercase commit SHAs. No changes were made.');process.exitCode=1}
