'use strict';
// The table has one profile per user. Distinct profile IDs with the same
// owner also indicate an inconsistent paged read, not two actionable rows.
const statuses=new Set(['draft','pending','approved','rejected','suspended']);
function validStudioProfiles(data){
 if(!Array.isArray(data))return false;
 const ids=new Set(),owners=new Set();
 for(const r of data){
  if(!r || typeof r!=='object' || Array.isArray(r) || typeof r.id!=='string' || !r.id.trim() || ids.has(r.id) || typeof r.revision!=='string' || !r.revision.trim() || typeof r.user_id!=='string' || !r.user_id.trim() || owners.has(r.user_id) || typeof r.status!=='string' || !statuses.has(r.status) || typeof r.name!=='string' || !r.name.trim() || typeof r.description!=='string' || !(r.website===null || typeof r.website==='string') || !(r.reason===null || typeof r.reason==='string'))return false;
  ids.add(r.id);owners.add(r.user_id);
 }
 return true;
}
module.exports={validStudioProfiles};
