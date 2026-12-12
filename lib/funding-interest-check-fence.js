'use strict';
// Synchronous companion to rendered check state. An old rendered "absent"
// must not unlock an uncertain write while a newer check is pending or has
// finished with a different result before React has committed its next render.
// This remains a point-in-time observation, never server-side idempotency.
function createInterestCheckFence() {
 const outcomes=new Map();
 return {
  begin(id){outcomes.set(id,'checking')},
  finish(id,outcome){outcomes.set(id,outcome === 'absent' ? 'absent' : 'blocked')},
  clear(id){outcomes.delete(id)},
  reset(){outcomes.clear()},
  permitsUnlock(id){return outcomes.get(id)==='absent'}
 };
}
module.exports={createInterestCheckFence};
