'use strict';
// Local copy of a validated profile read, not authorization or a transaction.
const fields=['id','user_id','name','description','website','status','revision','reason'];
function createStudioProfileSnapshot(){
 let rows=null;
 function matches(row){const current=rows?.get(row?.id);return !!current&&fields.every(field=>current[field]===row[field])}
 return {
  invalidate(){rows=null},
  install(data){rows=new Map(data.map(row=>[row.id,{...row}]))},
  matches,
  matchesOwn(row){return rows!==null&&(row==null?rows.size===0:rows.size===1&&matches(row))}
 };
}
module.exports={createStudioProfileSnapshot};
