'use strict';
// Build-time, local-only demo data. Exact URLs distinguish catalog entries;
// this is neither a trusted registry nor a durable review identity.
const {validateProgressGameUrl}=require('./progress-game-key');
function buildGamehubDemoCatalog(entries){
 if(!Array.isArray(entries)||entries.length===0||entries.length>50000)throw Error('Invalid local game catalog');
 const seen=new Map();
 for(const entry of entries){
  if(!entry||typeof entry.titolo!=='string')throw Error('Invalid local game title');
  const title=entry.titolo.trim();if(!title||title.length>300||/[\u0000-\u001f\u007f]/.test(title))throw Error('Invalid local game title');
  const url=validateProgressGameUrl(entry.url),img=validateProgressGameUrl(entry.img),previous=seen.get(url);
  if(previous&&(previous.titolo!==title||previous.img!==img))throw Error('Conflicting local game details');
  if(!previous)seen.set(url,{titolo:title,url,img});
 }
 return [...seen.values()];
}
module.exports={buildGamehubDemoCatalog};
