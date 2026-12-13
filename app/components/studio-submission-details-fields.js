'use client';
// Prototype presentation only. Parent owns drafts and all write/session fences.
// Do not wire to live submission until the coordinated backend is reviewed.
import {useId} from 'react';
import StudioCategorySearch from './studio-category-search';
import StudioCategoryNameInputDraft from './studio-category-name-input-draft';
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
   <StudioCategorySearch lang={locale} label={<>{copy[0]}{mark}</>} value={category} onChange={onCategoryChange} proposalLabel={copy[1]} selectName="category" required />
   {category==='__proposal__'&&<label><span>{copy[2]}{mark}</span><StudioCategoryNameInputDraft lang={locale} name="category-proposal" value={proposal} onChange={onProposalChange} describedBy={hintId}/><small id={hintId}>{copy[3]}</small></label>}
   <label className="studio-form-wide"><span>{englishLabel}{mark}</span><textarea required name="description-en" lang="en" dir="auto" maxLength={3000} value={drafts.en||''} onChange={e=>onDraftChange('en',e.target.value)} /></label>
   {locale!=='en'&&<label className="studio-form-wide"><span>{localLabel}{mark}</span><textarea required name="description-local" lang={locale} dir="auto" maxLength={3000} value={drafts[locale]||''} onChange={e=>onDraftChange(locale,e.target.value)} /></label>}
  </div>
 </fieldset>;
}
