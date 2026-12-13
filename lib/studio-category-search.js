'use strict';
// Search is a presentation aid only: the caller must still use an existing
// canonical category key and the server validates every submitted category.
// Strip optional marks on Latin and Arabic letters for accent-insensitive
// matching, but preserve marks that distinguish letters/vowels in scripts such
// as Devanagari and Japanese kana (e.g. खेल vs खल, バ vs ハ).
function fold(value){
 let loose=false,result='';
 for(const char of value.normalize('NFD')){
  if(/\p{M}/u.test(char)){if(!loose)result+=char;continue}
  loose=/[\p{Script=Latin}\p{Script=Arabic}]/u.test(char);result+=char;
 }
 return result.replace(/[đĐ]/g,'d').toLowerCase();
}
function findStudioCategories(groups,labels,query,otherLabels=[]){
 if(!Array.isArray(groups)||!labels||typeof labels!=='object'||typeof query!=='string'||!Array.isArray(otherLabels))return [];
 const needle=fold(query.trim());
 return groups.filter(group=>{
  if(!group||!Array.isArray(group.keys)||!group.keys.length||typeof group.slug!=='string'||typeof labels[group.index]!=='string')return false;
  if(!needle)return true;
  return [labels[group.index],group.slug,...group.keys,...otherLabels.map(other=>other?.[group.index])].some(value=>typeof value==='string'&&fold(value).includes(needle));
 });
}
module.exports={findStudioCategories};
