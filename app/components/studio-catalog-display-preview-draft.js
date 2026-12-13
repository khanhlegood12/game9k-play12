'use client';
// Local fictional preview, never published and never a real catalog check.
import {useState} from 'react';
import {LANGUAGES} from '../../lib/studio-submission-content';
import {previewStudioCatalogDisplayDraft} from '../../lib/studio-catalog-display-preview-draft';
import labels from '../../data/studio-viewer-language-draft.json';
import fallbackNotices from '../../data/description-fallback-notices.json';
import detailLabels from '../../data/studio-submission-details-fields.json';

export default function StudioCatalogDisplayPreviewDraft({descriptions,decision,proposal}){
 const [locale,setLocale]=useState('en');let preview;
 try{preview=previewStudioCatalogDisplayDraft({descriptions,decision,proposal,locale})}catch{return null}
 return <section data-catalog-simulation lang={locale} dir={locale==='ar'?'rtl':'ltr'}>
  <h3 lang="en" dir="ltr">Catalog display simulation — not published</h3>
  <label>{labels[locale]}<select name="viewer-language" value={locale} onChange={e=>setLocale(e.target.value)}>{LANGUAGES.map(code=><option key={code} value={code} lang={code}>{new Intl.DisplayNames([code,'en'],{type:'language'}).of(code)}</option>)}</select></label>
  <p>{detailLabels[locale][0]}: <bdi data-preview-category>{preview.category}</bdi></p>
  {preview.fallback&&<p className="translation-notice" data-preview-fallback>{fallbackNotices[locale]}</p>}
  <p className="studio-catalog-preview-description" data-catalog-description lang={preview.descriptionLanguage} dir="auto">{preview.description}</p>
 </section>;
}
