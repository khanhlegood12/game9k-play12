'use strict';
// Baselines record only this page session's confirmed response, not what is
// currently stored remotely. A blank form has no user-entered text to lose.
function hasInterestDraft(contacts,messages,confirmed){
 for(const id of new Set([...Object.keys(contacts),...Object.keys(messages)])){
  const contact=contacts[id]||'',message=messages[id]||'',saved=confirmed[id];
  if((contact||message)&&(!saved||contact!==saved.contact||message!==saved.message))return true;
 }
 return false;
}
module.exports={hasInterestDraft};
