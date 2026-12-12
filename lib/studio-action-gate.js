'use strict';
// Synchronous, in-memory suppression of overlapping UI actions in one mounted
// component. This is not server idempotency and does not cancel sent requests.
function createStudioActionGate() {
  let active = true, owner = null;
  function acquire() {
    if (!active || owner) return null;
    const token = {}; owner = token;
    return () => { if (!active || owner !== token) return false; owner = null; return true; };
  }
  function reset() { owner = null; }
  function dispose() { active = false; owner = null; }
  function isAvailable() { return active && owner === null; }
  return {acquire, reset, dispose, isAvailable};
}
module.exports = {createStudioActionGate};
