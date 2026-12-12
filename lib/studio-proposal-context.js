'use strict';
// Parent-owned local state for child proposal actions. Never authorization: the
// server RPCs still verify identity/role and reject invalid or duplicate data.
function createStudioProposalContext(){
 let games=null,admin=false;
 return {
  invalidate(){games=null;admin=false},
  installGames(rows){games=new Map(rows.map(row=>[row.id,{id:row.id,titolo:row.titolo,studio_name:row.studio_name}]))},
  setAdmin(value){admin=value===true},
  canReview(){return admin},
  hasGames(){return games!==null},
  matchesGame(game){const current=games?.get(game?.id);return !!current&&current.titolo===game.titolo&&current.studio_name===game.studio_name}
 };
}
module.exports={createStudioProposalContext};
