'use client';
// Prototype presentation only. Parent owns drafts and all write/session fences.
// Do not wire to live submission until the coordinated backend is reviewed.
import {useId} from 'react';
import categories from '../../data/categories.json';
import translations from '../../data/translations.json';
import labels from '../../data/studio-submission-details-fields.json';

export default function StudioSubmissionDetailsFields({lang,category,onCategoryChange,proposal,onProposalChange,drafts,onDraftChange,disabled=false}){
 const hintId=useId();
 const supported=Object.hasOwn(labels,lang),locale=supported?lang:'en',copy=labels[locale];
 const languageNames=new Intl.DisplayNames([locale,'en'],{type:'language'});
 const englishLabel=`${copy[4]} (${languageNames.of('en')})`;
 const localLabel=`${copy[4]} (${languageNames.of(locale)})`;
 const mark=<span aria-hidden="true"> *</span>;
 return <fieldset disabled={disabled} className="studio-form-group">
  <legend>{copy[0]} &amp; {copy[4]}</legend>
  <div className="studio-form-group-fields">
   <label>{copy[0]}{mark}<select required name="category" value={category} onChange={e=>onCategoryChange(e.target.value)}>
    {categories.map(group=><option key={group.index} value={group.keys[0]}>{translations[locale][13][group.index]}</option>)}
    <option value="__proposal__">{copy[1]}</option>
   </select></label>
   {category==='__proposal__'&&<label><span>{copy[2]}{mark}</span><input required name="category-proposal" maxLength={100} value={proposal} onChange={e=>onProposalChange(e.target.value)} aria-describedby={hintId}/><small id={hintId}>{copy[3]}</small></label>}
   <label className="studio-form-wide"><span>{englishLabel}{mark}</span><textarea required name="description-en" lang="en" dir="auto" maxLength={3000} value={drafts.en||''} onChange={e=>onDraftChange('en',e.target.value)} /></label>
   {locale!=='en'&&<label className="studio-form-wide"><span>{localLabel}{mark}</span><textarea required name="description-local" lang={locale} dir="auto" maxLength={3000} value={drafts[locale]||''} onChange={e=>onDraftChange(locale,e.target.value)} /></label>}
  </div>
 </fieldset>;
}
