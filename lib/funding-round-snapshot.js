'use strict';
// Synchronous companion to the rendered list. Only install data after the
// caller validates the complete read. This is not a server-side freshness or
// authorization guarantee; other clients can change a round immediately.
function createFundingRoundSnapshot(){
 let statuses=null,admin=false;
 return {
  invalidate(){statuses=null;admin=false},
  install(rows,isAdmin){statuses=new Map(rows.map(row=>[row.id,row.status]));admin=isAdmin===true},
  ready(){return statuses!==null},
  ids(){return statuses===null ? null : [...statuses.keys()]},
  isAdmin(){return statuses!==null&&admin},
  isOpen(id){return statuses!==null&&statuses.get(id)==='open'}
 };
}
module.exports={createFundingRoundSnapshot};
