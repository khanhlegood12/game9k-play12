'use strict';
// UI-only coordination. A matching new ID is a point-in-time observation, not
// proof of which actor created the row. The insert API does not return its ID.
const fields=['studio_name','game_title','version','description','status'];
const identityFields=['studio_name','game_title','version','description'];
function keyOf(round){return JSON.stringify(fields.map(key=>round[key]))}
function createFundingRoundCreateFence(){
 let entries=new Map();
 return {
  blocks(round){return entries.has(keyOf(round))},
  add(round,knownIds){const key=keyOf(round),entry={key,round:{...round},knownIds:new Set(knownIds)};entries.set(key,entry);return entry},
  snapshot(){return new Map(entries)},
  observe(started,rows){for(const [key,entry] of started){if(entries.get(key)!==entry)continue;if(rows.some(row=>!entry.knownIds.has(row.id)&&identityFields.every(field=>row[field]===entry.round[field])))entries.delete(key)}},
  warnings(){return [...entries.values()].map(({key,round})=>({key,title:round.game_title,version:round.version}))},
  reset(){entries.clear()}
 };
}
module.exports={createFundingRoundCreateFence};
