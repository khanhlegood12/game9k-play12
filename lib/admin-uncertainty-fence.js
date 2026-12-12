'use strict';
// Session-local UI coordination only. A successful read is a point-in-time
// observation, not idempotency or proof that an in-flight write cannot commit.
function createAdminUncertaintyFence(){
 const entries=new Map();
 return {
  mark(id,generation,target){const existing=entries.get(id);entries.set(id,{generation,checked:false,target:existing?.target ?? target})},
  beginRefresh(){for(const entry of entries.values())entry.checked=false},
  observe(generation,allows){for(const [id,entry] of entries)entry.checked=generation>entry.generation && allows(id)},
  observeOne(id,generation,allowed){const entry=entries.get(id);if(entry)entry.checked=generation>entry.generation && allowed===true},
  has(id){return entries.has(id)},
  target(id){return entries.get(id)?.target},
  matchesTarget(id,target){const entry=entries.get(id);return !entry || (typeof entry.target==='string' && entry.target===target)},
  checked(id){return entries.get(id)?.checked===true},
  remove(id){entries.delete(id)},
  reset(){entries.clear()}
 };
}
module.exports={createAdminUncertaintyFence};
