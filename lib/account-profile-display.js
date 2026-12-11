'use strict';
// Session fields and editable metadata are for display only, not identity or authorization.
// Reject invisible controls rather than silently changing what an identifier says.
const {formatFundingRegistrationDate}=require('./funding-registration-date');
// Joiners and combining marks may be meaningful inside a name, but a value
// made entirely of invisible characters should not appear as a blank field.
const VISIBLE=/[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Mark}]/u;
const FORBIDDEN=/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
function displayValue(value,maxLength){
 if(typeof value!=='string'||value.length>maxLength||FORBIDDEN.test(value))return null;
 const trimmed=value.trim();return trimmed && VISIBLE.test(trimmed)?trimmed:null;
}
function accountDisplayName(user) {
 const metadata=user && typeof user.user_metadata==='object' && user.user_metadata;
 for(const value of [metadata?.full_name,metadata?.name]){
  const safe=displayValue(value,200);if(safe)return safe;
 }
 return null;
}
function accountDisplayEmail(user){return displayValue(user?.email,320)}
function accountCreatedAt(user,lang){
 const value=user?.created_at,display=formatFundingRegistrationDate(value,lang);
 if(!display)return null;
 // The validator accepts PostgreSQL's space, lowercase z and abbreviated
 // offsets. Normalize only the HTML datetime spelling; retain microseconds.
 const dateTime=value.replace(' ','T').replace(/z$/i,'Z').replace(/([+-]\d{2})$/,'$1:00').replace(/([+-]\d{2})(\d{2})$/,'$1:$2');
 return {display,dateTime};
}
module.exports={accountDisplayName,accountDisplayEmail,accountCreatedAt};
