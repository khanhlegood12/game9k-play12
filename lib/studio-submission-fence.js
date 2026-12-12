'use strict';
// Mounted-session UI coordination only: a read cannot prove a lost write did
// not commit and is not an idempotency key. Backend permissions still apply.
function createStudioSubmissionFence(){
 let outcome=null,checked=false;
 return {
  uncertain(){outcome='uncertain';checked=false},
  confirmed(){outcome='confirmed';checked=false},
  blocksWrite(){return outcome!==null},
  isUncertain(){return outcome==='uncertain'},
  invalidateCheck(){checked=false},
  acceptCheck(){if(outcome==='uncertain')checked=true},
  canUnlock(){return outcome==='uncertain'&&checked},
  unlock(){if(outcome!=='uncertain'||!checked)return false;outcome=null;checked=false;return true},
  renderedSuccess(){if(outcome==='confirmed')outcome=null},
  reset(){outcome=null;checked=false}
 };
}
module.exports={createStudioSubmissionFence};
