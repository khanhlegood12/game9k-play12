'use strict';
// Search is a presentation aid only: the caller must still use an existing
// canonical category key and the server validates every submitted category.
function fold(value){return value.normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLowerCase()}
function findStudioCategories(groups,labels,query){
 if(!Array.isArray(groups)||!labels||typeof labels!=='object'||typeof query!=='string')return [];
 const needle=fold(query.trim());
 return groups.filter(group=>{
  if(!group||!Array.isArray(group.keys)||!group.keys.length||typeof group.slug!=='string'||typeof labels[group.index]!=='string')return false;
  if(!needle)return true;
  return [labels[group.index],group.slug,...group.keys].some(value=>typeof value==='string'&&fold(value).includes(needle));
 });
}
module.exports={findStudioCategories};
