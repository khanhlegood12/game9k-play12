'use strict';
// Client-side visibility hint, not server authorization or deployment proof.
function hasMatchingSubmission(rows,id,status){
 if(!Array.isArray(rows))return false;
 const matches=rows.filter(row=>row?.id===id);
 return matches.length===1&&matches[0].status===status;
}
function retainUnconfirmed(warnings,rows){
 if(!Array.isArray(rows))return warnings;
 return warnings.filter(entry=>!hasMatchingSubmission(rows,entry.id,entry.status));
}
function recordUnconfirmed(warnings,id,status,title){
 const entry={id,status};if(typeof title==='string' && title)entry.title=title;
 return [...warnings.filter(entry=>entry.id!==id),entry];
}
module.exports={hasMatchingSubmission,retainUnconfirmed,recordUnconfirmed};
