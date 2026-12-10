'use strict';
// Validate one RPC page before rendering. Offset pages are independent reads;
// even a valid page cannot prove that concurrent changes skipped no rows.
function validStudioDirectoryPage(data){
 if(!Array.isArray(data)||data.length>8)return false;
 const seen=new Set();
 for(const row of data){
  if(!row || typeof row!=='object' || Array.isArray(row) || typeof row.id!=='string' || !row.id.trim() || seen.has(row.id) || typeof row.name!=='string' || !row.name.length || typeof row.description!=='string' || !(row.website===null || typeof row.website==='string'))return false;
  seen.add(row.id);
 }
 return true;
}
module.exports={validStudioDirectoryPage};
