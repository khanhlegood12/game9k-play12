'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import SiteHeader from '../components/site-header';
import {useLanguage} from '../components/language';
import {supabase} from '../components/supabase-client';
import {createProgressContext} from '../../lib/progress-context';
import {createFamilyInvitationPreviewBrowserView} from '../../lib/family-invitation-preview-browser-view';
import copy from '../../data/family-staging-invitation.json';
import '../family-demo/family-demo.css';

// Test accounts and isolated test project only. The code remains in an
// uncontrolled input/private view, never in React state, a URL or storage.
export default function StagingInvitation(){
 const {lang}=useLanguage(),t=copy[lang]||copy.en,progress=useRef(null),view=useRef(null),code=useRef(null),alive=useRef(false),generation=useRef(0),running=useRef(null),timer=useRef(null);
 const [account,setAccount]=useState(null),[preview,setPreview]=useState({status:'hidden'}),[unknown,setUnknown]=useState(false),[busy,setBusy]=useState(false),[agree,setAgree]=useState(false),[recovery,setRecovery]=useState(false),[outcome,setOutcome]=useState(null);
 function clearCode(){if(code.current)code.current.value=''}
 useEffect(()=>{
  alive.current=true;let p,v,stopContext,stopView;
  try{
   p=createProgressContext(supabase);v=createFamilyInvitationPreviewBrowserView({window,document,navigator,client:supabase,context:p});progress.current=p;view.current=v;
   stopContext=p.subscribe(()=>{if(!alive.current)return;generation.current++;if(timer.current!==null){clearTimeout(timer.current);timer.current=null}if(running.current==='confirm'||running.current==='recover')setOutcome('unknown');else setOutcome(null);running.current=null;setBusy(false);clearCode();setAgree(false);setRecovery(false);setAccount(p.getContext());setPreview({status:'hidden'});setUnknown(v.hasUnknown())});
   stopView=v.subscribe(()=>{if(!alive.current)return;const snapshot=v.getSnapshot();setPreview(snapshot);setUnknown(v.hasUnknown());if(snapshot.status!=='ready'){clearCode();setAgree(false)}});
   if(!p.start())throw Error('Unavailable');
  }catch{setOutcome('unavailable');stopContext?.();stopView?.();v?.dispose();p?.dispose();progress.current=null;view.current=null}
  return ()=>{alive.current=false;generation.current++;if(timer.current!==null)clearTimeout(timer.current);clearCode();stopContext?.();stopView?.();v?.dispose();p?.dispose();progress.current=null;view.current=null};
 },[]);
 async function perform(kind,work){
  if(!view.current||running.current)return;const current=++generation.current;running.current=kind;setBusy(true);setOutcome(null);
  // Abort stops local waiting only. A timed-out write may still commit.
  const deadline=setTimeout(()=>view.current?.invalidate(),10000);timer.current=deadline;
  try{const result=await work();if(!alive.current||generation.current!==current)return;setOutcome(result)}
  catch{if(alive.current&&generation.current===current)setOutcome(kind==='confirm'||kind==='recover'?'unknown':'unavailable')}
  finally{clearTimeout(deadline);if(timer.current===deadline)timer.current=null;if(alive.current&&generation.current===current){running.current=null;setBusy(false);setAgree(false);setRecovery(false);setUnknown(view.current?.hasUnknown()||false)}}
 }
 function show(){
  if(!view.current||busy||unknown)return;const value=code.current?.value||'';clearCode();
  void perform('preview',async()=>await view.current.preview(value)?null:'unavailable');
 }
 function accept(){if(!agree||preview.status!=='ready'||busy)return;void perform('confirm',async()=>{const r=await view.current.confirm(true);return r.status==='accepted'?'accepted':r.status==='unknown'?'unknown':'unavailable'})}
 function recover(){if(!recovery||!account||busy)return;void perform('recover',async()=>{const r=await view.current.fencePrior(true);return r.status==='fenced'?'fenced':r.status==='unknown'?'unknown':'unavailable'})}
 function refresh(){if(!progress.current||busy)return;progress.current.invalidate();void progress.current.refresh()}
 return <main className="family-demo"><SiteHeader/><div className="family-demo-banner" role="note"><strong>{t.banner}</strong><p>{t.warning}</p></div><section className="family-demo-card"><h1>{t.title}</h1>
  <p>{account?<>{t.account} <bdi>{account.userId.slice(-8)}</bdi></>:t.noAccount}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" disabled={busy||!progress.current} onClick={refresh}>{t.refresh}</button><Link href="/family-consent-staging/">{t.consent}</Link><Link href="/account/">{t.signIn}</Link></div>
  <p>{t.secret}</p><label className="family-demo-name-label"><span>{t.input}</span><input ref={code} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={64} disabled={!account||busy||unknown} dir="ltr" /></label><button type="button" className="family-demo-action" disabled={!account||busy||unknown} onClick={show}>{t.preview}</button>
  <div role="status" aria-live="polite">{busy?<p>{t.processing}</p>:outcome?<p>{t[outcome]}</p>:null}</div>
  {!busy&&preview.status==='ready'&&<div><p><strong>{preview.role==='parent'?t.parent:t.player}</strong></p><p>{t.sender}: <bdi>{preview.nickname}</bdi></p><p>{t.expires}: <time dateTime={preview.expiresAt}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(preview.expiresAt))}</time></p><p>{t.identity}</p><label><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> {t.agree}</label><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" disabled={!agree} onClick={accept}>{t.accept}</button><button type="button" className="family-demo-secondary" onClick={()=>{view.current?.invalidate();setAgree(false)}}>{t.dismiss}</button></div></div>}
  {account&&<div><p>{t.recoverInfo}</p><p>{t.recoverMore}</p><label><input type="checkbox" checked={recovery} disabled={busy} onChange={e=>setRecovery(e.target.checked)}/> {t.recoverAgree}</label><button type="button" className="family-demo-secondary" disabled={busy||!recovery} onClick={recover}>{t.recover}</button></div>}
 </section></main>;
}
