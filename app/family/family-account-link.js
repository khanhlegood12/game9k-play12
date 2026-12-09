'use client';
import {useEffect,useRef,useState} from 'react';
import {useLanguage} from '../components/language';
import preview from '../../data/family-public-preview-translations.json';
import texts from '../../data/family-account-share-translations.json';

// Only copies the same-origin, generic account URL after a deliberate click.
// It does not send a message, identify a referrer or create a family link.
export default function FamilyAccountLink(){
 const {lang}=useLanguage(),t=texts[lang];
 const [state,setState]=useState('idle'),active=useRef(null),generation=useRef(0);
 useEffect(()=>()=>{generation.current++;active.current=null},[]);
 async function copy(){
  if(active.current)return;
  const ticket=++generation.current, operation={timer:null};active.current=operation;setState('copying');
  try{
   const url=new URL('/account/',window.location.origin).href;
   await Promise.race([Promise.resolve().then(()=>navigator.clipboard.writeText(url)),new Promise((_,reject)=>{operation.timer=setTimeout(()=>reject(Error('timeout')),5000)})]);
   if(generation.current===ticket)setState('copied');
  }catch{if(generation.current===ticket)setState('unknown')}
  finally{clearTimeout(operation.timer);if(active.current===operation)active.current=null}
 }
 return <section className="family-demo-card family-account-share" aria-labelledby="family-account-share-heading"><h2 id="family-account-share-heading">{t.title}</h2><p>{t.description}</p><p>{preview[lang].accountNote}</p><div className="family-account-share-actions"><a href="/account/">{preview[lang].account}</a><button type="button" className="family-demo-secondary" disabled={state==='copying'} onClick={copy}>{t.copy}</button></div><p role="status" aria-live="polite">{state==='copied'?t.copied:state==='unknown'?t.unknown:''}</p></section>;
}
