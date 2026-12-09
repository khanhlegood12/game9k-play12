'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import SiteHeader from '../components/site-header';
import {useLanguage} from '../components/language';
import {supabase} from '../components/supabase-client';
import translations from '../../data/family-staging-account-translations.json';
import {createFamilyStagingAccountReader} from '../../lib/family-staging-account-reader';
import '../family-demo/family-demo.css';

// Unlinked staging diagnostic: only a verified user's own profile is read.
export default function StagingAccount(){
 const {lang}=useLanguage(),t=translations[lang],reader=useRef(null),[state,setState]=useState({status:'checking'});
 useEffect(()=>{
  try{reader.current=createFamilyStagingAccountReader(supabase,setState)}catch{setState({status:'unavailable'})}
  const focus=()=>reader.current?.refresh();window.addEventListener('focus',focus);
  return ()=>{window.removeEventListener('focus',focus);reader.current?.dispose();reader.current=null};
 },[]);
 const index={checking:3,signed_out:4,disabled:5,enabled:6,unavailable:7}[state.status]??7;
 return <main className="family-demo"><SiteHeader /><div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div><section className="family-demo-card" aria-labelledby="family-staging-heading"><h1 id="family-staging-heading">{t[2]}</h1><p role="status" aria-live="polite">{t[index]}</p><p>{t[10]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" onClick={()=>reader.current?.refresh()} disabled={!reader.current}>{t[8]}</button><Link href="/account/">{t[9]}</Link></div></section></main>;
}
