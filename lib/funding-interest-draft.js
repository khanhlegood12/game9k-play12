'use strict';
// Baselines record only this page session's confirmed response, not what is
// currently stored remotely. A blank form has no user-entered text to lose.
function interestDraftIds(contacts,messages,confirmed){
 return [...new Set([...Object.keys(contacts),...Object.keys(messages)])].filter(id=>{
  const contact=contacts[id]||'',message=messages[id]||'',saved=confirmed[id];
  return !!((contact||message)&&(!saved||contact!==saved.contact||message!==saved.message));
 });
}
function hasInterestDraft(contacts,messages,confirmed){return interestDraftIds(contacts,messages,confirmed).length>0}
module.exports={hasInterestDraft,interestDraftIds};
