'use strict';
// Advisory only. PostgreSQL's partial unique index remains authoritative.
// Compare exact values, trimming only ASCII spaces as PostgreSQL btrim does;
// case and collation rules may detect additional duplicates on the server.
function hasKnownActiveVersion(rows,userId,gameId,version){
 if(!Array.isArray(rows)||typeof userId!=='string'||!userId||typeof gameId!=='string'||!gameId||typeof version!=='string')return false;
 const normalized=version.replace(/^ +| +$/g,'');if(!normalized)return false;
 return rows.some(row=>row?.studio_user_id===userId&&row.submission_id===gameId&&row.version===normalized&&(row.status==='pending'||row.status==='approved'));
}
// Includes every status; this is only a point-in-time count of exact matches,
// not evidence that a particular uncertain submission did or did not commit.
function countMatchingVersions(rows,userId,gameId,version){
 if(!Array.isArray(rows)||typeof userId!=='string'||!userId||typeof gameId!=='string'||!gameId||typeof version!=='string')return 0;
 const normalized=version.replace(/^ +| +$/g,'');if(!normalized)return 0;
 return rows.filter(row=>row?.studio_user_id===userId&&row.submission_id===gameId&&row.version===normalized).length;
}
module.exports={hasKnownActiveVersion,countMatchingVersions};
