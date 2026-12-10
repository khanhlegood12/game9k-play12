'use strict';
// Supabase user metadata is editable/unverified and is for display only.
function accountDisplayName(user) {
  const metadata = user && typeof user.user_metadata === 'object' && user.user_metadata;
  for (const value of [metadata?.full_name, metadata?.name]) {
    if (typeof value === 'string' && value.trim() && value.length <= 200) return value.trim();
  }
  return null;
}
module.exports = {accountDisplayName};
