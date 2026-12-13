'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import StudioSubmissionDetailsFields from '../components/studio-submission-details-fields';
import StudioCategoryReviewDraft from '../components/studio-category-review-draft';
import StudioDescriptionReviewDraft from '../components/studio-description-review-draft';
import StudioCatalogDisplayPreviewDraft from '../components/studio-catalog-display-preview-draft';
import {useLanguage,LanguageSelector} from '../components/language';
import {LANGUAGES,selectDescriptions} from '../../lib/studio-submission-content';
import reviewLanguages from '../../data/studio-review-language-draft.json';
import '../components/studio.css';

// No account or actual submission. Form values are local to the tab and
// disappear on reload; the site may persist the language preference locally.
export default function Demo(){
 const {lang}=useLanguage();
 const [category,setCategory]=useState('puzzle'),[proposal,setProposal]=useState(''),[drafts,setDrafts]=useState({en:''}),[result,setResult]=useState(''),[reviewInput,setReviewInput]=useState(null),[decision,setDecision]=useState(null),[reviewLanguage,setReviewLanguage]=useState('en');
 const previousLanguage=useRef(lang);
 // Previewed data and review decisions describe an exact snapshot. Once any
 // field or the current interface language changes, do not display stale
 // decisions as if they applied to the new submission.
 function invalidate(){setResult('');setReviewInput(null);setDecision(null)}
 useLayoutEffect(()=>{if(previousLanguage.current!==lang){previousLanguage.current=lang;invalidate()}},[lang]);
 function submit(e){e.preventDefault();try{const description=selectDescriptions(drafts,lang);if(category==='__proposal__'&&!proposal.trim())throw Error('Missing category');const snapshot={category:category==='__proposal__'?null:category,proposal:category==='__proposal__'?proposal.trim():null,descriptions:description};setReviewInput(snapshot);setDecision(null);setReviewLanguage(lang);setResult(JSON.stringify(snapshot,null,2))}catch{setResult('Invalid input')}}
 return <main className="studio-page"><section className="studio-panel"><h1>Studio form prototype</h1><p>Fictional preview: form data stays in this tab and is discarded on reload. Your language preference may be saved locally.</p><LanguageSelector/><form className="studio-form" onSubmit={submit}>
  <StudioSubmissionDetailsFields lang={lang} category={category} onCategoryChange={value=>{invalidate();setCategory(value)}} proposal={proposal} onProposalChange={value=>{invalidate();setProposal(value)}} drafts={drafts} onDraftChange={(code,value)=>{invalidate();setDrafts(current=>({...current,[code]:value}))}}/>
  <button type="submit">Preview data</button>
 </form>{result&&<pre data-preview-result style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{result}</pre>}
 {reviewInput&&<section lang={reviewLanguage} dir={reviewLanguage==='ar'?'rtl':'ltr'} data-review-simulation><h2 lang="en" dir="ltr">Admin simulation — no approval or publication</h2><label>{reviewLanguages[reviewLanguage]}<select name="review-language" value={reviewLanguage} onChange={e=>setReviewLanguage(e.target.value)}>{LANGUAGES.map(code=><option key={code} value={code} lang={code}>{new Intl.DisplayNames([code,'en'],{type:'language'}).of(code)}</option>)}</select></label><StudioDescriptionReviewDraft lang={reviewLanguage} descriptions={reviewInput.descriptions}/><StudioCategoryReviewDraft key={result} lang={reviewLanguage} proposedName={reviewInput.proposal} submittedCategory={reviewInput.category} reservedSlugs={['account','admin','api','about','studio','studios','family','funding','whitepaper']} onDecision={setDecision}/>{decision&&<><pre data-review-result style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(decision,null,2)}</pre><StudioCatalogDisplayPreviewDraft descriptions={reviewInput.descriptions} proposal={reviewInput.proposal} decision={decision}/></>}</section>}
 </section></main>;
}
