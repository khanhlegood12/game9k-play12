'use client';
// Local review UI prototype. It does not authenticate or authorize anyone and
// must not be connected to writes without server-side review and session fences.
import {useState} from 'react';
import groups from '../../data/categories.json';
import catalogText from '../../data/translations.json';
import labels from '../../data/studio-category-review-draft.json';
import {resolveCategoryDecision,isPublishedCategoryName} from '../../lib/studio-submission-content';
import StudioCategorySearch from './studio-category-search';
import StudioCategoryNameInputDraft from './studio-category-name-input-draft';

export default function StudioCategoryReviewDraft({lang,proposedName,submittedCategory,reservedSlugs,onDecision}){
 const locale=Object.hasOwn(labels,lang)?lang:'en',t=labels[locale];
 // Preserve the submitted selection; never silently substitute the first
 // catalog category if a snapshot is missing or no longer recognized.
 const initialChoice=proposedName&&submittedCategory==null?'__new__':!proposedName&&groups.some(group=>group.keys.includes(submittedCategory))?submittedCategory:'';
 const [choice,setChoice]=useState(initialChoice);
 const [name,setName]=useState(proposedName||''),[key,setKey]=useState(''),[error,setError]=useState(false);
 const registry=groups.map(item=>({slug:item.slug,keys:item.keys,name:catalogText.en[13][item.index]}));
 function preview(e){
  e.preventDefault();
  try{
   const choiceData=choice==='__new__'?{kind:'new',name,key}:{kind:'existing',key:choice};
   const result=resolveCategoryDecision(registry,choiceData);
   if(result.kind==='new'&&(!Array.isArray(reservedSlugs)||reservedSlugs.includes(result.key)||isPublishedCategoryName(result.name,groups,catalogText)))throw Error('Reserved path or existing category');
   setError(false);onDecision(result);
  }catch{setError(true);onDecision(null)}
 }
 return <form onSubmit={preview} className="studio-form">
  <fieldset className="studio-form-group"><legend>{t[0]}</legend>
   {proposedName&&<p>{t[1]}: <bdi>{proposedName}</bdi></p>}
   <StudioCategorySearch lang={locale} label={t[2]} value={choice} onChange={value=>{setChoice(value);setError(false);onDecision(null)}} selectName="review-category" proposalLabel={proposedName?t[3]:undefined} proposalValue="__new__" required placeholder={t[2]} />
   {choice==='__new__'&&<><label>{t[4]}<StudioCategoryNameInputDraft lang={locale} name="review-category-name" value={name} onChange={value=>{setName(value);setError(false);onDecision(null)}}/></label><label>{t[5]}<input required maxLength={60} name="review-category-key" dir="ltr" value={key} onChange={e=>{setKey(e.target.value);setError(false);onDecision(null)}}/></label></>}
   {error&&<p role="alert">{t[7]}</p>}
  </fieldset><button type="submit">{t[6]}</button>
 </form>;
}
