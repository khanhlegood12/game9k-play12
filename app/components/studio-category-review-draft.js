'use client';
// Local review UI prototype. It does not authenticate or authorize anyone and
// must not be connected to writes without server-side review and session fences.
import {useState} from 'react';
import groups from '../../data/categories.json';
import catalogText from '../../data/translations.json';
import labels from '../../data/studio-category-review-draft.json';
import {resolveCategoryDecision} from '../../lib/studio-submission-content';

export default function StudioCategoryReviewDraft({lang,proposedName,reservedSlugs,onDecision}){
 const locale=Object.hasOwn(labels,lang)?lang:'en',t=labels[locale];
 const [choice,setChoice]=useState(proposedName?'__new__':groups[0].keys[0]);
 const [name,setName]=useState(proposedName||''),[key,setKey]=useState(''),[error,setError]=useState(false);
 const registry=groups.map(item=>({slug:item.slug,keys:item.keys,name:catalogText.en[13][item.index]}));
 function preview(e){
  e.preventDefault();
  try{
   const choiceData=choice==='__new__'?{kind:'new',name,key}:{kind:'existing',key:choice};
   const result=resolveCategoryDecision(registry,choiceData);
   if(result.kind==='new'&&(!Array.isArray(reservedSlugs)||reservedSlugs.includes(result.key)))throw Error('Reserved path');
   setError(false);onDecision(result);
  }catch{setError(true);onDecision(null)}
 }
 return <form onSubmit={preview} className="studio-form">
  <fieldset className="studio-form-group"><legend>{t[0]}</legend>
   {proposedName&&<p>{t[1]}: <bdi>{proposedName}</bdi></p>}
   <label>{t[2]}<select name="review-category" value={choice} onChange={e=>{setChoice(e.target.value);setError(false);onDecision(null)}}>
    {groups.map(group=><option key={group.slug} value={group.keys[0]}>{catalogText[locale][13][group.index]}</option>)}
    {proposedName&&<option value="__new__">{t[3]}</option>}
   </select></label>
   {choice==='__new__'&&<><label>{t[4]}<input required maxLength={100} name="review-category-name" value={name} onChange={e=>{setName(e.target.value);setError(false);onDecision(null)}}/></label><label>{t[5]}<input required maxLength={60} name="review-category-key" dir="ltr" value={key} onChange={e=>{setKey(e.target.value);setError(false);onDecision(null)}}/></label></>}
   {error&&<p role="alert">{t[7]}</p>}
  </fieldset><button type="submit">{t[6]}</button>
 </form>;
}
