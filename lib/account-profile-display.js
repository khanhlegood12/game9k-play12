'use strict';
// Session fields and editable metadata are for display only, not identity or authorization.
// Reject invisible controls rather than silently changing what an identifier says.
const FORBIDDEN=/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
function displayValue(value,maxLength){
 if(typeof value!=='string'||value.length>maxLength||FORBIDDEN.test(value))return null;
 const trimmed=value.trim();return trimmed||null;
}
function accountDisplayName(user) {
 const metadata=user && typeof user.user_metadata==='object' && user.user_metadata;
 for(const value of [metadata?.full_name,metadata?.name]){
  const safe=displayValue(value,200);if(safe)return safe;
 }
 return null;
}
function accountDisplayEmail(user){return displayValue(user?.email,320)}
module.exports={accountDisplayName,accountDisplayEmail};
