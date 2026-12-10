'use strict';
// Offset pages are separate reads: a concurrent insert/delete can repeat a
// row. Reject detectable duplicate/missing IDs rather than treating the list
// as authoritative. Unique IDs do not prove no rows were skipped.
function validateFundingList(result){
 if(result?.error)return result;
 if(!Array.isArray(result?.data))return {data:null,error:{message:'Unavailable'}};
 const seen=new Set();
 for(const row of result.data){
  if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id))return {data:null,error:{message:'Unavailable'}};
  seen.add(row.id);
 }
 return result;
}
// The admin selects these fields explicitly. Validate the whole batch before
// rendering private registration details; never include data in error messages.
function validateFundingRegistrations(result){
 const checked=validateFundingList(result);
 if(checked?.error)return checked;
 if(checked.data.some(row=>typeof row.round_id!=='string'||!row.round_id||typeof row.contact!=='string'||typeof row.message!=='string'||typeof row.created_at!=='string'))return {data:null,error:{message:'Unavailable'}};
 return checked;
}
module.exports={validateFundingList,validateFundingRegistrations};
