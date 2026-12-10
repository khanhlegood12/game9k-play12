'use client';
import {useEffect,useRef,useState} from 'react';
import {useLanguage} from './language';
import {supabase} from './supabase-client';
import {createStudioLoadScope} from '../../lib/studio-load-scope';
import {isStudioInputUrl} from '../../lib/submission-url';
import copy from '../../data/studio-profile-directory-translations.json';
import extra from '../../data/studio-profile-extra-translations.json';
import emptyPage from '../../data/studio-directory-empty-page.json';
export default function StudioDirectory(){
 const {lang}=useLanguage(),t=copy[lang],x=extra[lang];const [page,setPage]=useState(0),[rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[retry,setRetry]=useState(0);const gen=useRef(0);
 useEffect(()=>{let alive=true;const current=++gen.current,scope=createStudioLoadScope();setLoading(true);setError(false);setRows([]);
  (async()=>{try{if(!supabase)throw Error('Unavailable');const result=await scope.wait(()=>supabase.rpc('game9k_public_studio_directory',{p_offset:page*8}).abortSignal(scope.signal));if(!alive||current!==gen.current)return;if(result?.error||!Array.isArray(result?.data)||result.data.length>8||result.data.some(r=>!r?.id)||new Set(result.data.map(r=>r.id)).size!==result.data.length)throw Error('Unavailable');setRows(result.data)}catch{if(alive&&current===gen.current)setError(true)}finally{scope.finish();if(alive&&current===gen.current)setLoading(false)}})();
  return()=>{alive=false;scope.cancel();scope.finish()};
 },[page,retry]);
 return <section className="studio-panel"><h1>{t[0]}</h1><p>{x[0]}</p>{loading?<p role="status">{t[3]}</p>:error?<p role="status">{t[4]} <button type="button" onClick={()=>setRetry(n=>n+1)}>{t[5]}</button></p>:!rows.length?<p role="status">{page===0?t[2]:emptyPage[lang]}</p>:rows.map(r=><article className="studio-card" key={r.id}><h2><bdi>{r.name}</bdi></h2><p dir="auto">{r.description}</p>{r.website&&isStudioInputUrl(r.website)&&!r.website.includes('@')&&!r.website.includes('\\')&&<a href={r.website} target="_blank" rel="noopener noreferrer"><bdi>{r.website}</bdi></a>}</article>)}<nav className="studio-pagination" aria-label={t[6]}><button type="button" disabled={loading||page===0} onClick={()=>setPage(page-1)}>{x[3]}</button><span aria-live="polite">{page+1}</span><button type="button" disabled={loading||error||rows.length<8||page>=12500} onClick={()=>setPage(page+1)}>{x[4]}</button></nav></section>;
}
