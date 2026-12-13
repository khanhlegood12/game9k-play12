'use strict';
// Offline presentation aid only: never authenticates, writes or authorizes a PR.
// Even "current" is an observation that can immediately become stale. The
// caller must bind the receipt to the exact sent request, fetch an
// authoritative coherent snapshot after receiving the
// receipt, fence the session, and use an atomic server-side claim with an
// expected revision. This helper is not wired to the Studio UI.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const category=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses=new Set(['pending','rejected','pr_creating','pr_open','pr_closed','pr_merged']);
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function classifyReviewObservationDraft({decision,receipt,submission,details}={}){
 // Do not turn malformed or missing reads into success, absence, or failure.
 if(!object(decision)||!uuid.test(decision.submissionId||'')||!uuid.test(decision.requestId||'')||!uuid.test(decision.oldRevision||'')||typeof decision.key!=='string'||decision.key.length>60||!category.test(decision.key)||!(decision.newName===null||(typeof decision.newName==='string'&&decision.newName.trim().length>0&&[...decision.newName].length<=100&&!/[\u0000-\u001f\u007f]/.test(decision.newName))))return 'unavailable';
 if(!uuid.test(receipt||'')||receipt===decision.oldRevision||!object(submission)||!object(details)||submission.id!==decision.submissionId||details.submission_id!==decision.submissionId||!statuses.has(submission.status)||typeof submission.categoria!=='string'||!category.test(submission.categoria)||submission.categoria.length>60||!uuid.test(details.review_revision||'')||typeof details.category_reviewed!=='boolean'||!(details.reviewed_category_name===null||typeof details.reviewed_category_name==='string'))return 'unavailable';
 // A change to a different revision is not a failed write: the original
 // decision may have committed and then been superseded by another admin.
 if(details.review_revision!==receipt)return 'superseded';
 // SQL prototype uses PostgreSQL btrim, which removes ordinary spaces only.
 const expectedName=decision.newName===null?null:decision.newName.replace(/^ +| +$/g,'');
 if(details.category_reviewed!==true||submission.categoria!==decision.key||details.reviewed_category_name!==expectedName)return 'inconsistent';
 if(submission.status!=='pending')return 'no-longer-pending';
 return 'current';
}
module.exports={classifyReviewObservationDraft};
