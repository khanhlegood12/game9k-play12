'use strict';
const {validateSubmissionHistory}=require('./submission-list-integrity');
// Each offset page is validated independently; concurrent changes can still
// cause skipped or repeated events across distinct page reads.
function validateProfileHistoryPage(result){
 const checked=validateSubmissionHistory(result);
 if(checked?.error)return checked;
 const data=checked.data;
 if(data.length>8 || data.some(row=>typeof row.action!=='string' || !row.action || !(row.actor_id===null || typeof row.actor_id==='string') || !(row.reason===null || typeof row.reason==='string') || typeof row.created_at!=='string'))return {data:null,error:{message:'Unavailable'}};
 return checked;
}
module.exports={validateProfileHistoryPage};
