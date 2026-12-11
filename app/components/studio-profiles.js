'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import StudioProfileHistory from './studio-profile-history';
import {createStudioLoadScope} from '../../lib/studio-load-scope';
import {validStudioProfiles} from '../../lib/studio-profile-list-integrity';
import {isConfirmedStudioProfileWrite} from '../../lib/studio-profile-write-result';
import {fetchAllPages,pageSlice,PAGE_SIZE} from '../../lib/studio-pagination';
import {isStudioInputUrl} from '../../lib/submission-url';
import profileText from '../../data/studio-profile-translations.json';
import adminText from '../../data/studio-profile-admin-translations.json';
import searchText from '../../data/studio-profile-admin-search-translations.json';
import extraText from '../../data/studio-profile-extra-translations.json';
import uncertainText from '../../data/studio-profile-uncertain-translations.json';
import observedText from '../../data/studio-profile-observed-translations.json';
import missingReviewText from '../../data/studio-profile-review-missing-translations.json';
import unlockText from '../../data/admin-rejection-unlock-translations.json';
import jumpText from '../../data/studio-profile-jump-translations.json';
import refreshConfirm from '../../data/studio-profile-refresh-confirm.json';
import leaveConfirm from '../../data/studio-profile-leave-confirm.json';
import pendingText from '../../data/studio-profile-pending.json';

const statuses={draft:8,pending:9,approved:10,rejected:11,suspended:12};
const columns='id,user_id,name,description,website,status,revision,reason,updated_at';
export default function StudioProfiles({client,user,admin,lang,signOutWarning,otherDraftAtRisk}){
 const t=profileText[lang],a=adminText[lang],x=extraText[lang];
 const panelRef=useRef(null),descriptionPrefix=useId();
 const [jump,setJump]=useState(null);
 const [rows,setRows]=useState([]),[form,setForm]=useState({name:'',description:'',website:''}),[reason,setReason]=useState({}),[page,setPage]=useState(1),[filter,setFilter]=useState(''),[search,setSearch]=useState('');
 const [loading,setLoading]=useState(true),[error,setError]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
 const [uncertain,setUncertain]=useState(false),[checked,setChecked]=useState(false),uncertainRef=useRef(false);
 const active=useRef(false),generation=useRef(0),read=useRef(null),write=useRef(null),locked=useRef(false);
 const reviewFences=useRef(new Map()),[reviewWarnings,setReviewWarnings]=useState([]);
 function updateReviewFences(update){const next=update(new Map(reviewFences.current));reviewFences.current=next;setReviewWarnings([...next.values()])}
 async function load(){
  setJump(null);const n=++generation.current;read.current?.cancel();const scope=createStudioLoadScope();read.current=scope;const checkUncertain=uncertainRef.current,checkReviews=new Set(reviewFences.current.keys());setLoading(true);setError(false);if(checkUncertain)setChecked(false);if(checkReviews.size)updateReviewFences(map=>{for(const [id,w] of map)map.set(id,{...w,checked:false,searched:false});return map});
  try{
   const result=admin?await fetchAllPages((start,end)=>client.from('game9k_studio_profiles').select(columns).order('updated_at',{ascending:false}).order('id',{ascending:false}).range(start,end),500,scope.signal):await scope.wait(()=>client.from('game9k_studio_profiles').select(columns).eq('user_id',user.id).maybeSingle().abortSignal(scope.signal));
   if(!active.current||n!==generation.current)return;
   if(result.error)throw Error('Unavailable');
   if(!admin&&result.data!==null&&(!result.data||result.data.user_id!==user.id))throw Error('Unavailable');
   const data=admin?result.data:(result.data?[result.data]:[]);
   if(!validStudioProfiles(data))throw Error('Unavailable');
   setRows(data);if(!admin&&!uncertainRef.current){
    if(data[0])setForm({name:data[0].name,description:data[0].description||'',website:data[0].website||''});
    else if(rows[0])setForm(current=>{
     // Clear the old saved values when the row disappears, but never discard
     // a user's local edits simply because a refresh found no profile.
     const previous=rows[0],dirty=current.name.trim()!==previous.name||current.description!==(previous.description||'')||current.website.trim()!==(previous.website||'');
     return dirty?current:{name:'',description:'',website:''};
    });
   }if(checkUncertain&&uncertainRef.current)setChecked(true);else if(!uncertainRef.current)setNotice(null);if(checkReviews.size)updateReviewFences(map=>{for(const [id,w] of map)if(checkReviews.has(id))map.set(id,{...w,checked:data.some(r=>r.id===id),searched:true});return map});
  }catch{if(active.current&&n===generation.current)setError(true)}finally{scope.finish();if(read.current===scope)read.current=null;if(active.current&&n===generation.current)setLoading(false)}
 }
 useEffect(()=>{active.current=true;void load();return()=>{active.current=false;generation.current++;read.current?.cancel();write.current?.cancel();locked.current=false;uncertainRef.current=false;reviewFences.current=new Map()}},[user.id,admin]);
 async function run(name,args,target){
  if(locked.current||uncertainRef.current||read.current||loading||error||(target&&reviewFences.current.has(target.id)))return;locked.current=true;setBusy(true);setNotice(null);++generation.current;read.current?.cancel();
  const scope=createStudioLoadScope();write.current=scope;
  try{const result=await scope.wait(()=>client.rpc(name,args).abortSignal(scope.signal));if(!active.current||write.current!==scope)return;if(!isConfirmedStudioProfileWrite(name,result,name==='game9k_save_studio_profile'?(rows[0]?.id||null):null))throw Error('Unconfirmed');setNotice('done')}
  catch{if(active.current&&write.current===scope){if(target)updateReviewFences(map=>map.set(target.id,{...target,checked:false,searched:false}));else{uncertainRef.current=true;setUncertain(true);setChecked(false);setNotice('unknown')}}}
  finally{scope.finish();if(write.current===scope)write.current=null;if(active.current){setBusy(false);locked.current=false}}
 }
 const profile=rows[0];
 const dirty=!!profile&&(form.name.trim()!==profile.name||form.description!==(profile.description||'')||form.website.trim()!==(profile.website||''));
 // Warn on any visible difference, even whitespace that save would trim.
 const changed=profile?(form.name!==profile.name||form.description!==(profile.description||'')||form.website!==(profile.website||'')):!!(form.name||form.description||form.website);
 useLayoutEffect(()=>{
  if(admin||!signOutWarning)return;
  const entry={userId:user.id,warn:changed||uncertain||busy};
  signOutWarning.current=entry;
  return()=>{if(signOutWarning.current===entry)signOutWarning.current=null};
 },[admin,user.id,changed,uncertain,busy,signOutWarning]);
 useEffect(()=>{
  if(admin||(!changed&&!uncertain&&!busy))return;
  const warn=event=>{event.preventDefault();event.returnValue=''};
  window.addEventListener('beforeunload',warn);
  return()=>window.removeEventListener('beforeunload',warn);
 },[admin,changed,uncertain,busy]);
 function refresh(){
  // An uncertain write retains the draft during load; it must remain possible
  // to check the server without acknowledging or repeating the write.
  if(!admin&&!uncertainRef.current&&changed&&!window.confirm(refreshConfirm[lang]||refreshConfirm.en))return;
  void load();
 }
 function save(e){e.preventDefault();if(uncertainRef.current||read.current||loading||error||locked.current)return;if(!form.name.trim()||form.name.length>100){setNotice('name');return}if(form.description.length>1000){setNotice('description');return}if(form.website&&(!isStudioInputUrl(form.website)||(form.website.includes('@')||form.website.includes('\\')))){setNotice('website');return}
  void run('game9k_save_studio_profile',{p_expected_user_id:user.id,p_revision:profile?.revision||null,p_name:form.name.trim(),p_description:form.description,p_website:form.website.trim()||null});
 }
 function submit(){if(!profile||!['draft','rejected'].includes(profile.status))return;void run('game9k_submit_studio_profile',{p_expected_user_id:user.id,p_revision:profile.revision})}
 function decide(row,decision){if(locked.current||read.current||loading||error||reviewFences.current.has(row.id))return;const needs=['reject','suspend'].includes(decision),value=(reason[row.id]||'').trim();if(needs&&!value)return;const question=decision==='reject'?a[19].replace('{studio}',row.name):decision==='suspend'?a[20].replace('{studio}',row.name):`${decision==='approve'?a[13]:x[1]} — ${row.name}?`;if(!window.confirm(question))return;void run('game9k_review_studio_profile',{p_profile_id:row.id,p_expected_admin_id:user.id,p_revision:row.revision,p_decision:decision,p_reason:needs?value:null},{id:row.id,name:row.name,decision})}
 const disabled=busy||loading||error||uncertain||!!notice;
 const query=search.trim().toLowerCase();const filtered=rows.filter(row=>(!filter||row.status===filter)&&(!query||row.name.toLowerCase().includes(query)));const paged=pageSlice(filtered,page);
 function showProfile(id){
  if(!admin||loading||error||read.current)return;
  const index=rows.findIndex(row=>row.id===id);if(index<0)return;
  setFilter('');setSearch('');setPage(Math.floor(index/PAGE_SIZE)+1);setJump(id);
 }
 useEffect(()=>{
  if(!jump||loading||error)return;
  const target=[...(panelRef.current?.querySelectorAll('article[data-studio-profile]')||[])].find(node=>node.dataset.studioProfile===jump);
  if(target){target.focus();setJump(null)}
 },[jump,loading,error,page,filter,search,rows]);
 return <section className="studio-panel" ref={panelRef}><h2>{admin?a[0]:t[0]}</h2><p>{admin?a[1]:t[1]}</p><p>{x[0]} {x[5]}</p><button type="button" className="action-secondary" disabled={busy||loading} onClick={refresh}>{x[2]}</button>
 {admin&&reviewWarnings.map((w,index)=>{const descriptionId=`${descriptionPrefix}-warning-${index}`;const observed=w.checked?rows.find(row=>row.id===w.id):null;return <div className="studio-message studio-message--info" role="status" key={w.id}><p><bdi id={descriptionId}>{w.name} · {w.id}</bdi> — {w.decision==='approve'?a[13]:w.decision==='reject'?a[14]:w.decision==='suspend'?a[15]:x[1]}. {uncertainText[lang]}</p>{observed&&<p>{t[10]} {a[statuses[observed.status]]} · <bdi>{observed.name}</bdi> · <bdi>{observed.revision}</bdi>{observed.reason&&<> · <span dir="auto">{observed.reason}</span></>}</p>}{w.searched&&!w.checked&&<p>{missingReviewText[lang]}</p>}<button type="button" className="action-secondary" aria-describedby={descriptionId} disabled={loading||error||!rows.some(row=>row.id===w.id)} onClick={()=>showProfile(w.id)}>{jumpText[lang]}<span className="sr-only"> — <bdi>{w.name} · {w.id}</bdi></span></button> <button type="button" aria-describedby={descriptionId} disabled={!w.checked||loading||busy||error} onClick={()=>{if(!read.current&&!error&&reviewFences.current.get(w.id)?.checked)updateReviewFences(map=>{map.delete(w.id);return map})}}>{unlockText[lang]}</button></div>})}
 {loading&&<p role="status">{t[12]}</p>}{!admin&&busy&&<p role="status">{pendingText[lang]||pendingText.en}</p>}{error&&<p role="status">{t[13]}</p>}{notice&&<p role="status">{notice==='done'?x[6]:notice==='name'?t[24]:notice==='description'?t[25]:notice==='website'?t[26]:uncertainText[lang]} {notice==='unknown'&&<button type="button" disabled={!checked||loading||busy||error} onClick={()=>{if(checked&&!read.current&&!error&&uncertainRef.current){uncertainRef.current=false;setUncertain(false);setChecked(false);setNotice(null)}}}>{unlockText[lang]}</button>} {x[2]}</p>}
 {!admin&&!loading&&!error&&<><p>{t[10]} {profile?a[statuses[profile.status]]:x[8]}</p>{profile?.status==='approved'&&<p>{t[16]}</p>}{profile?.status==='rejected'&&<p>{t[17]}</p>}{profile?.status==='suspended'&&<p>{t[18]}</p>}{profile?.reason&&<p>{t[14]} <span dir="auto">{profile.reason}</span></p>}
 {uncertain&&checked&&profile&&<div className="studio-message studio-message--info"><p>{observedText[lang]}</p><dl><dt>{t[4]}</dt><dd dir="auto">{profile.name}</dd><dt>{t[5]}</dt><dd dir="auto">{profile.description}</dd><dt>{t[6]}</dt><dd dir="auto">{profile.website||'—'}</dd></dl></div>}
 {profile?.status!=='suspended'&&<form className="studio-profile-form" onSubmit={save}><label>{t[4]}<input disabled={busy} required maxLength={100} value={form.name} onChange={e=>{setForm({...form,name:e.target.value});if(['name','description','website'].includes(notice))setNotice(null)}} /></label><label>{t[6]}<input disabled={busy} type="url" dir="ltr" maxLength={2048} value={form.website} onChange={e=>{setForm({...form,website:e.target.value});if(['name','description','website'].includes(notice))setNotice(null)}} /></label><label className="studio-form-wide">{t[5]}<textarea disabled={busy} maxLength={1000} value={form.description} onChange={e=>{setForm({...form,description:e.target.value});if(['name','description','website'].includes(notice))setNotice(null)}} /></label><button type="submit" disabled={disabled||(profile&&!dirty)}>{profile?t[8]:t[7]}</button>{profile&&['draft','rejected'].includes(profile.status)&&<button type="button" className="action-secondary" disabled={disabled||dirty} onClick={submit}>{t[9]}</button>}{dirty&&<p className="studio-form-wide">{x[7]}</p>}</form>}
 {profile&&<StudioProfileHistory client={client} id={profile.id} lang={lang} />}<Link href="/studios/" onNavigate={event=>{if((changed||uncertain||busy||otherDraftAtRisk?.())&&!window.confirm(leaveConfirm[lang]||leaveConfirm.en))event.preventDefault()}}>{t[23]}</Link></>}
 {admin&&!loading&&!error&&<><label>{a[6]}<select value={filter} onChange={e=>{setJump(null);setFilter(e.target.value);setPage(1)}}><option value="">{a[7]}</option>{Object.keys(statuses).map(key=><option key={key} value={key}>{a[statuses[key]]}</option>)}</select></label><label>{searchText[lang][0]}<input type="search" maxLength={100} value={search} onChange={e=>{setJump(null);setSearch(e.target.value);setPage(1)}} /></label>{!filtered.length&&<p>{filter||query?searchText[lang][1]:a[5]}</p>}{paged.items.map((row,index)=><article className="studio-card" key={row.id} data-studio-profile={row.id} tabIndex={-1}><h3><bdi>{row.name}</bdi></h3><span className="sr-only" id={`${descriptionPrefix}-profile-${index}`}><bdi>{row.name} · {row.id}</bdi></span><p>{a[statuses[row.status]]}</p><p dir="auto">{row.description}</p>{row.website&&isStudioInputUrl(row.website)&&<a href={row.website} target="_blank" rel="noopener noreferrer">{a[18]} <bdi>{row.website}</bdi></a>}<StudioProfileHistory client={client} id={row.id} lang={lang} descriptionId={`${descriptionPrefix}-profile-${index}`} />{row.reason&&<p>{t[14]} <span dir="auto">{row.reason}</span></p>}{['pending','approved'].includes(row.status)&&<label>{a[16]}<textarea aria-describedby={`${descriptionPrefix}-profile-${index}`} maxLength={1000} value={reason[row.id]||''} onChange={e=>setReason({...reason,[row.id]:e.target.value})} /></label>}<div className="studio-actions">{row.status==='pending'&&<><button type="button" disabled={disabled||reviewFences.current.has(row.id)} aria-describedby={`${descriptionPrefix}-profile-${index}`} onClick={()=>decide(row,'approve')}>{a[13]}</button><button type="button" disabled={disabled||reviewFences.current.has(row.id)||!(reason[row.id]||'').trim()} aria-describedby={`${descriptionPrefix}-profile-${index}`} onClick={()=>decide(row,'reject')}>{a[14]}</button></>}{row.status==='approved'&&<button type="button" disabled={disabled||reviewFences.current.has(row.id)||!(reason[row.id]||'').trim()} aria-describedby={`${descriptionPrefix}-profile-${index}`} onClick={()=>decide(row,'suspend')}>{a[15]}</button>}{row.status==='suspended'&&<button type="button" disabled={disabled||reviewFences.current.has(row.id)} aria-describedby={`${descriptionPrefix}-profile-${index}`} onClick={()=>decide(row,'restore')}>{x[1]}</button>}</div></article>)}{paged.pages>1&&<nav className="studio-pagination" aria-label={a[26]}><button type="button" disabled={paged.current===1} onClick={()=>setPage(paged.current-1)}>{x[3]}</button><span>{paged.current} / {paged.pages}</span><button type="button" disabled={paged.current===paged.pages} onClick={()=>setPage(paged.current+1)}>{x[4]}</button></nav>}</>}
 </section>;
}
