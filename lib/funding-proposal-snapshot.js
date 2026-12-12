'use strict';
const {hasKnownActiveVersion}=require('./funding-proposal-duplicate');
// This is only a local copy of one validated read, not a transaction, an
// authorization decision, or proof that another client has not changed it.
const fields=['id','submission_id','studio_user_id','studio_name','game_title','version','description','status'];
function createFundingProposalSnapshot(){
 let rows=null;
 return {
  invalidate(){rows=null},
  install(data){rows=data.map(row=>({...row}))},
  ready(){return rows!==null},
  hasActiveVersion(user,game,version){return rows!==null&&hasKnownActiveVersion(rows,user,game,version)},
  matches(row,status){const latest=rows?.find(item=>item.id===row?.id);return !!latest&&latest.status===status&&fields.every(field=>latest[field]===row[field])}
 };
}
module.exports={createFundingProposalSnapshot};
