'use strict';
// These RPCs return PostgreSQL void. Unexpected responses mean unknown outcome,
// not rollback; local checks do not establish server authenticity.
function isExpectedVoidWrite(result){
 try{
  return !!result && typeof result==='object' && !Array.isArray(result) &&
   result.error===null && result.data===null && Number.isInteger(result.status) && result.status>=200 && result.status<300;
 }catch{return false}
}
module.exports={isExpectedVoidWrite};
