'use strict';
// Inserts use the SDK's default minimal return. An unexpected envelope is an
// unknown outcome, not proof of rollback or a safe invitation to retry.
function isExpectedMinimalInsert(result){
 try{return !!result&&typeof result==='object'&&!Array.isArray(result)&&result.error===null&&result.data===null&&Number.isInteger(result.status)&&result.status>=200&&result.status<300}catch{return false}
}
module.exports={isExpectedMinimalInsert};
