'use client';
// Unwired draft input: SQL counts Unicode code points in the raw name, while
// HTML maxlength counts UTF-16 units. A larger native cap keeps input bounded
// while allowing an over-limit name to be shown and corrected without slicing
// the controlled value during IME composition.
import {useId,useLayoutEffect,useRef} from 'react';
import limits from '../../data/studio-category-name-limit.json';

export default function StudioCategoryNameInputDraft({lang,name,value,onChange,describedBy}){
 const input=useRef(null),hint=useId(),locale=Object.hasOwn(limits,lang)?lang:'en',message=limits[locale];
 const tooLong=[...value].length>100;
 useLayoutEffect(()=>{input.current?.setCustomValidity(tooLong?message:'')},[tooLong,message]);
 return <><input ref={input} required name={name} maxLength={400} dir="auto" value={value} onChange={e=>onChange(e.target.value)} aria-invalid={tooLong||undefined} aria-describedby={[describedBy,hint].filter(Boolean).join(' ')} /><small id={hint}>{message}</small></>;
}
