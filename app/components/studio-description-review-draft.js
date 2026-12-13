'use client';
// Fictional presentation only. The caller must obtain and authorize real
// submission data separately; never use this component as a security check.
import labels from '../../data/studio-submission-details-fields.json';
import {LANGUAGES} from '../../lib/studio-submission-content';

export default function StudioDescriptionReviewDraft({lang,descriptions}){
 const locale=Object.hasOwn(labels,lang)?lang:'en';
 if(!descriptions||typeof descriptions!=='object'||Array.isArray(descriptions))return null;
 const keys=Object.keys(descriptions),local=keys.filter(key=>key!=='en');
 if(!Object.hasOwn(descriptions,'en')||local.length>1||keys.some(key=>!LANGUAGES.includes(key))||keys.some(key=>typeof descriptions[key]!=='string'||!descriptions[key].trim()||descriptions[key].length>3000))return null;
 const names=new Intl.DisplayNames([locale,'en'],{type:'language'});
 return <dl className="studio-description-review" data-review-descriptions>
  {['en',...local].map(code=><div key={code}><dt>{labels[locale][4]} ({names.of(code)})</dt><dd lang={code} dir="auto">{descriptions[code]}</dd></div>)}
 </dl>;
}
