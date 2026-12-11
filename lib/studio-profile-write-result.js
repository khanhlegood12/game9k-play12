'use strict';
// The SDK's successful RPC envelope is not itself proof of a commit when the
// response is malformed. These checks are local feedback, not authorization.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isConfirmedStudioProfileWrite(name,result,expectedId=null){
 try{
  if(!result||typeof result!=='object'||Array.isArray(result))return false;
  const {data,error,status}=result;
  if(error!==null||!Number.isInteger(status)||status<200||status>=300)return false;
  if(name==='game9k_save_studio_profile'){
   if(typeof data!=='string'||!UUID.test(data))return false;
   return expectedId===null||(typeof expectedId==='string'&&UUID.test(expectedId)&&data.toLowerCase()===expectedId.toLowerCase());
  }
  return (name==='game9k_submit_studio_profile'||name==='game9k_review_studio_profile')&&data===null;
 }catch{return false}
}
module.exports={isConfirmedStudioProfileWrite};
