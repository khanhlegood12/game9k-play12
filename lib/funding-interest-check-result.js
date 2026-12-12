'use strict';
// A failed or malformed read is neither evidence of absence nor permission to
// lift a local fence. This checks the SDK envelope, not server authorization.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function classifyInterestCheck(result){
 try{
  if(!result||typeof result!=='object'||Array.isArray(result)||result.error!==null||!Number.isInteger(result.status)||result.status<200||result.status>=300||!Array.isArray(result.data)||result.data.length>1)return 'error';
  if(result.data.length===0)return 'absent';
  const row=result.data[0];
  return row&&typeof row==='object'&&!Array.isArray(row)&&typeof row.id==='string'&&UUID.test(row.id)?'found':'error';
 }catch{return 'error'}
}
module.exports={classifyInterestCheck};
