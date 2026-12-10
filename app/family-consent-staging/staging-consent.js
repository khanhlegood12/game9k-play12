'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import SiteHeader from '../components/site-header';
import {useLanguage} from '../components/language';
import {supabase} from '../components/supabase-client';
import {createStagingConsent} from '../../lib/family-staging-consent';
import translations from '../../data/family-staging-consent-translations.json';
import '../family-demo/family-demo.css';

export default function StagingConsent(){
 const {lang}=useLanguage(),t=translations[lang],controller=useRef(null);
 const [state,setState]=useState({status:'idle'}),[name,setName]=useState(''),[age,setAge]=useState(false),[confirm,setConfirm]=useState(false),[invalid,setInvalid]=useState(false);
 useEffect(()=>{
  try{controller.current=createStagingConsent(supabase,s=>{setState(s);setAge(false);setConfirm(false);setInvalid(false)});setState({status:'idle'})}catch{setState({status:'unavailable'})}
  return ()=>{controller.current?.dispose();controller.current=null};
 },[]);
 async function submit(){const result=await controller.current?.confirm({confirmed:confirm,ageConfirmed:age,nickname:name});if(result?.status==='invalid')setInvalid(true)}
 const busy=state.status==='loading'||state.status==='saving';
 return <main className="family-demo"><SiteHeader /><div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p></div><section className="family-demo-card"><h1>{t[2]}</h1><p>{t[17]}</p><p>{t[4]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" disabled={busy||!controller.current} onClick={()=>controller.current?.prepare()}>{t[3]}</button><Link href="/account/">{t[18]}</Link></div>
  <div role="status" aria-live="polite">{busy?<p>{t[13]}</p>:state.status==='applied'?<p>{t[14]}</p>:state.status==='unknown'?<p>{t[15]}</p>:state.status==='unavailable'?<p>{t[16]}</p>:null}</div>
  {state.status==='ready'&&<div className="family-demo-invite"><p>{t[5]} <bdi>{state.email}</bdi></p><h2>{state.enabled?t[7]:t[6]}</h2>{state.enabled?<p>{t[8]}</p>:<><label className="family-demo-name-label">{t[9]}<input type="text" maxLength={80} value={name} onChange={e=>setName(e.target.value)} /></label><label><input type="checkbox" checked={age} onChange={e=>setAge(e.target.checked)} />{t[10]}</label></>}<label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} />{t[11]}</label><button type="button" className="family-demo-action" disabled={!confirm||(!state.enabled&&!age)} onClick={submit}>{t[12]}</button>{invalid&&<p role="alert">{t[19]}</p>}</div>}
 </section></main>;
}
