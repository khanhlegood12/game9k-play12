'use client';
import {useId,useRef,useState} from 'react';
import groups from '../../data/categories.json';
import translations from '../../data/translations.json';
import messages from '../../data/studio-category-search.json';
import {findStudioCategories} from '../../lib/studio-category-search';
const allLabels=Object.values(translations).map(value=>value[13]);

// This searches existing categories only. The filter never creates a category
// and does not change the selected canonical key until the user chooses one.
export default function StudioCategorySearch({lang,label,value,onChange,proposalLabel,proposalValue="__proposal__",selectName,required=false,showProposalLimitation=false,placeholder}){
 const [query,setQuery]=useState(''),statusId=useId(),helpId=useId(),selectRef=useRef(null),locale=Object.hasOwn(messages,lang)?lang:'en',copy=messages[locale];
 const labels=translations[locale][13],matches=findStudioCategories(groups,labels,query,allLabels),selected=groups.find(group=>group.keys.includes(value));
 const retained=!!selected&&!matches.some(group=>group.keys[0]===selected.keys[0]);
 const shown=retained?groups.filter(group=>group===selected||matches.includes(group)):matches;
 // A search filters choices but does not itself select a result. Make the
 // retained value explicit even when there are matching alternatives.
 const proposalRetained=!!proposalLabel && value===proposalValue && !!query.trim();
 // The production form cannot yet submit a new-category proposal. Do not
 // imply that an unmatched search query will be sent with the game. The local
 // preview supplies proposalLabel and intentionally has a different flow.
 const notice=!matches.length?(proposalLabel||showProposalLimitation?copy[1]:`${copy[1]} ${copy[4]}`):(retained||proposalRetained)?copy[3]:'';
 const description=[notice?statusId:null,showProposalLimitation&&!proposalLabel?helpId:null].filter(Boolean).join(' ')||undefined;
 return <>
  <label><span>{copy[0]}</span><input type="search" name="category-search" aria-label={copy[0]} autoComplete="off" maxLength={120} value={query} aria-describedby={description} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.preventDefault()}} /><span id={statusId} aria-live="polite">{notice}</span></label>
  {showProposalLimitation&&!proposalLabel&&<p id={helpId} className="form-guidance">{copy[4]}</p>}
  {proposalLabel&&!matches.length&&value!==proposalValue&&<button type="button" className="action-secondary" onClick={()=>{onChange(proposalValue);selectRef.current?.focus()}}>{proposalLabel}</button>}
  <label>{label}<select ref={selectRef} name={selectName} required={required} aria-describedby={description} value={value} onChange={e=>onChange(e.target.value)}>
   {placeholder&&<option value="" disabled>{placeholder}</option>}
   {shown.map(group=><option key={group.index} value={group===selected?value:group.keys[0]}>{labels[group.index]}{retained&&group===selected?` (${copy[2]})`:''}</option>)}
   {proposalLabel&&<option value={proposalValue}>{proposalLabel}</option>}
  </select></label>
 </>;
}
