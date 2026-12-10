'use strict';
// The submit RPC returns a PostgreSQL UUID. A malformed response does not
// establish failure or rollback: callers must treat it as an unknown outcome.
function isProposalId(value){
 return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
module.exports={isProposalId};
