'use strict';
// Validated, session-local UI snapshot. Not authorization or a transaction.
function createStudioAdminSnapshot(){
 let rows=null;
 return {
  invalidate(){rows=null},
  install(data){rows=new Map(data.map(({id,status,pr_url})=>[id,{status,pr_url}]))},
  matches(row){const found=rows?.get(row?.id);return !!found&&found.status===row.status&&found.pr_url===row.pr_url},
 };
}
module.exports={createStudioAdminSnapshot};
