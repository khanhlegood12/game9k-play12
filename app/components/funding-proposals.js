'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import submissionPending from '../../data/studio-submission-pending.json';
import {hasKnownActiveVersion,countMatchingVersions} from '../../lib/funding-proposal-duplicate';
import {isProposalId} from '../../lib/funding-proposal-result';
import {createStudioLoadScope} from '../../lib/studio-load-scope';
import {isExpectedVoidWrite} from '../../lib/studio-void-write-result';
import {validateFundingProposals} from '../../lib/funding-list-integrity';
import {createFundingProposalSnapshot} from '../../lib/funding-proposal-snapshot';
import {formatFundingRegistrationDate} from '../../lib/funding-registration-date';
import proposalDates from '../../data/funding-proposal-date-translations.json';
import listLoading from '../../data/list-loading-translations.json';
import proposalStale from '../../data/funding-proposal-stale-translations.json';
import proposalSearch from '../../data/funding-proposal-search-translations.json';
import proposalJump from '../../data/funding-proposal-jump-translations.json';
import reviewObserved from '../../data/funding-proposal-review-observed.json';
import reviewRefresh from '../../data/funding-proposal-review-refresh.json';
import submitRefresh from '../../data/funding-proposal-submit-refresh.json';
import submitObserved from '../../data/funding-proposal-submit-observed.json';
import gameReadiness from '../../data/funding-proposal-game-readiness.json';
import submitUncertain from '../../data/studio-submit-uncertain-translations.json';
import submitUnlock from '../../data/studio-submit-unlock-translations.json';
import reviewUncertain from '../../data/funding-review-uncertain-translations.json';
import reviewUnlock from '../../data/admin-rejection-unlock-translations.json';
import {fetchAllPages,pageSlice,PAGE_SIZE} from '../../lib/studio-pagination';
import texts from '../../data/funding-proposal-translations.json';
import studioText from '../../data/studio-translations.json';

function ProposalDate({value,label,lang}){
 const display=formatFundingRegistrationDate(value,lang);
 return display ? <p>{label}: <time dateTime={value}>{display}</time></p> : null;
}

// Server RPCs enforce ownership and admin authorization; local gates only
// suppress duplicate clicks and stale component results, not remote writes.
export default function FundingProposals({client,user,admin,games,lang,gamesReady=true,gamesError=false,draftWarning,canAct,isSessionCurrent,getSessionRevision,sessionRevision,accessReady}){
 const t=texts[lang],st=studioText[lang];
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[notice,setNotice]=useState(null),[busy,setBusy]=useState(false),[page,setPage]=useState(1);
 const [filter,setFilter]=useState(admin?'pending':'all'),[search,setSearch]=useState('');
 const [uncertain,setUncertain]=useState(false),[checked,setChecked]=useState(false),[uncertainSubmission,setUncertainSubmission]=useState(null),[uncertainMatchCount,setUncertainMatchCount]=useState(null);
 const uncertainRef=useRef(false),checkedRef=useRef(false),checkedRevisionRef=useRef(null);
 const dataRevision=useRef(null);
 const snapshot=useRef(null);if(!snapshot.current)snapshot.current=createFundingProposalSnapshot();
 const reviewFences=useRef(new Map()),[reviewWarnings,setReviewWarnings]=useState([]);
 const refreshFences=useRef(new Map()),[refreshWarnings,setRefreshWarnings]=useState([]);
 const submitFences=useRef(new Map()),[submitWarnings,setSubmitWarnings]=useState([]);
 function updateSubmitFences(update){const next=update(new Map(submitFences.current));submitFences.current=next;setSubmitWarnings([...next.values()])}
 function updateRefreshFences(update){const next=update(new Map(refreshFences.current));refreshFences.current=next;setRefreshWarnings([...next.values()])}
 function updateReviewFences(update){const next=update(new Map(reviewFences.current));reviewFences.current=next;setReviewWarnings([...next.values()])}
 const [game,setGame]=useState(''),[version,setVersion]=useState(''),[description,setDescription]=useState(''),[reasons,setReasons]=useState({});
 const draftAtRisk=!admin&&!!(game||version||description||busy||uncertain);
 useLayoutEffect(()=>{
  if(admin||!draftWarning)return;
  const entry={userId:user.id,warn:draftAtRisk};draftWarning.current=entry;
  return()=>{if(draftWarning.current===entry)draftWarning.current=null};
 },[admin,user.id,draftAtRisk,draftWarning]);
 useEffect(()=>{
  if(!draftAtRisk)return;
  const warn=event=>{event.preventDefault();event.returnValue=''};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[draftAtRisk]);
 const descriptionRef=useRef(null),panelRef=useRef(null),duplicateId=useId();
 const [jump,setJump]=useState(null);
 const awaitingSubmit=!admin&&hasKnownActiveVersion(submitWarnings,user.id,game,version);
 const duplicate=!admin&&!loading&&!error&&hasKnownActiveVersion(rows,user.id,game,version);
 const live=useRef(false),sequence=useRef(0),scope=useRef(null),action=useRef(null),locked=useRef(false);
 async function load(){
  if(!isSessionCurrent?.()||!canAct?.())return;
  snapshot.current.invalidate();dataRevision.current=null;checkedRef.current=false;checkedRevisionRef.current=null;const readRevision=getSessionRevision?.(),checkSubmits=new Set(submitFences.current.keys()),checkReviews=new Set(reviewFences.current.keys()),checkRefreshes=new Set(refreshFences.current.keys());setJump(null);const pendingCheck=uncertainRef.current?uncertainSubmission:null;const generation=++sequence.current;scope.current?.cancel();const read=createStudioLoadScope();scope.current=read;setLoading(true);setError(false);if(uncertainRef.current){setChecked(false);setUncertainMatchCount(null)}if(reviewFences.current.size)updateReviewFences(map=>{for(const [id,value] of map)map.set(id,{...value,checked:false,searched:false,observedStatus:null});return map});
  try{
   const {data,error}=validateFundingProposals(await read.wait(()=>fetchAllPages((start,end)=>{
    let q=client.from('game9k_funding_proposals').select('id,submission_id,studio_user_id,studio_name,game_title,version,description,status,rejection_reason,created_at,reviewed_at');
    if(!admin)q=q.eq('studio_user_id',user.id);
    return q.order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end);
   },500,read.signal)),admin?undefined:user.id);
   if(live.current&&isSessionCurrent?.()&&generation===sequence.current&&readRevision===getSessionRevision?.()&&canAct?.()){if(error){setError(true)}else{snapshot.current.install(data);dataRevision.current=readRevision;setRows(data||[]);setError(false);if(submitFences.current.size)updateSubmitFences(map=>{for(const [id,value] of map)if(checkSubmits.has(id)&&data.some(row=>row.id===id&&row.studio_user_id===value.studio_user_id&&row.submission_id===value.submission_id&&row.version===value.version))map.delete(id);return map});if(refreshFences.current.size)updateRefreshFences(map=>{for(const [id,value] of map)if(checkRefreshes.has(id)&&data.some(row=>row.id===id&&row.status===value.expected))map.delete(id);return map});if(uncertainRef.current&&pendingCheck){checkedRef.current=true;checkedRevisionRef.current=readRevision;setChecked(true);setUncertainMatchCount(countMatchingVersions(data,user.id,pendingCheck.id,pendingCheck.version))}if(reviewFences.current.size)updateReviewFences(map=>{for(const [id,value] of map){if(checkReviews.has(id)){const observed=data.find(row=>row.id===id);map.set(id,{...value,checked:observed?.status==='pending',checkedRevision:readRevision,searched:true,observedStatus:observed?.status||null})}}return map})}}
  }catch{if(live.current&&isSessionCurrent?.()&&generation===sequence.current&&readRevision===getSessionRevision?.()&&canAct?.())setError(true)}finally{read.finish();if(scope.current===read)scope.current=null;if(live.current&&isSessionCurrent?.()&&generation===sequence.current)setLoading(false)}
 }
 useEffect(()=>{live.current=true;setBusy(false);void load();return()=>{live.current=false;sequence.current++;scope.current?.cancel();action.current?.cancel();action.current=null;locked.current=false;uncertainRef.current=false;checkedRef.current=false;snapshot.current.invalidate();reviewFences.current=new Map();refreshFences.current=new Map();submitFences.current=new Map()}},[client,user.id,admin]);
 useEffect(()=>{if(accessReady&&live.current&&!locked.current&&!scope.current&&!error&&dataRevision.current!==sessionRevision)void load()},[admin,accessReady,sessionRevision,busy,loading,error]);
 async function submit(e){
  e.preventDefault();const selectedGame=games.find(g=>g.id===game);if(!selectedGame||!canAct?.(selectedGame)||!live.current||!snapshot.current.ready()||dataRevision.current!==getSessionRevision?.()||locked.current||uncertainRef.current||scope.current||loading||error||!gamesReady||duplicate||snapshot.current.hasActiveVersion(user.id,game,version)||hasKnownActiveVersion([...submitFences.current.values()],user.id,game,version)||!games.some(g=>g.id===game)||!version.trim()||!description.trim())return;
  const submitted={id:game,title:typeof selectedGame?.titolo==='string'&&selectedGame.titolo.trim()?selectedGame.titolo:game,version:version.replace(/^ +| +$/g,'')};
  locked.current=true;setBusy(true);setNotice('pending');const work=createStudioLoadScope();action.current=work;let dispatched=false;
  try{
   const result=await work.wait(()=>{
    // A parent read or auth event may invalidate the context before this
    // deferred transport callback starts, even though the click was valid.
    if(!live.current||!isSessionCurrent?.()||action.current!==work||!canAct?.(selectedGame)||!snapshot.current.ready()||dataRevision.current!==getSessionRevision?.()||scope.current||uncertainRef.current||snapshot.current.hasActiveVersion(user.id,game,version)||hasKnownActiveVersion([...submitFences.current.values()],user.id,game,version))throw Error('Context changed');
    dispatched=true;return client.rpc('game9k_submit_funding_proposal',{p_submission_id:game,p_expected_user_id:user.id,p_version:version,p_description:description}).abortSignal(work.signal);
   });
   if(!live.current||!isSessionCurrent?.()||action.current!==work)return;
   if(result.error||!isProposalId(result.data)){setUncertainSubmission(submitted);uncertainRef.current=true;checkedRef.current=false;setUncertain(true);setChecked(false);setNotice('unknown');return}
   updateSubmitFences(map=>map.set(result.data,{id:result.data,submission_id:submitted.id,title:submitted.title,studio_user_id:user.id,version:submitted.version,status:'pending'}));setVersion('');setDescription('');setNotice('success');await load();
  }catch{if(live.current&&isSessionCurrent?.()&&action.current===work){if(dispatched){setUncertainSubmission(submitted);uncertainRef.current=true;checkedRef.current=false;setUncertain(true);setChecked(false);setNotice('unknown')}else setNotice(null)}}finally{work.finish();if(action.current===work){action.current=null;locked.current=false;if(live.current&&isSessionCurrent?.())setBusy(false)}}
 }
 function useRejected(row){
  const selectedGame=games.find(g=>g.id===row.submission_id);
  if(admin||!selectedGame||!canAct?.(selectedGame)||!live.current||dataRevision.current!==getSessionRevision?.()||locked.current||scope.current||!snapshot.current.matches(row,'rejected')||busy||loading||error||!gamesReady||row.studio_user_id!==user.id||!games.some(g=>g.id===row.submission_id))return;
  if((version.trim()||description.trim())&&!window.confirm(t[21]))return;
  if(!canAct?.(selectedGame)||!live.current||dataRevision.current!==getSessionRevision?.()||locked.current||scope.current||!snapshot.current.matches(row,'rejected'))return;
  setGame(row.submission_id);setVersion(row.version);setDescription(row.description);
  descriptionRef.current?.focus();
 }
 async function review(row,approve){
  const reason=(reasons[row.id]||'').trim();if(!live.current||!admin||!canAct?.()||dataRevision.current!==getSessionRevision?.()||!snapshot.current.matches(row,'pending')||locked.current||scope.current||loading||error||reviewFences.current.has(row.id)||refreshFences.current.has(row.id)||row.status!=='pending'||(!approve&&!reason))return;
  const question=t[approve?25:26].replace(/\{(game|version)\}/g,(_,field)=>field==='game'?row.game_title:row.version);
  if(!window.confirm(question))return;
  if(!live.current||!canAct?.()||dataRevision.current!==getSessionRevision?.()||locked.current||scope.current||!snapshot.current.matches(row,'pending')||reviewFences.current.has(row.id)||refreshFences.current.has(row.id))return;
  locked.current=true;setBusy(true);setNotice(null);const work=createStudioLoadScope();action.current=work;let dispatched=false;
  try{
   const result=await work.wait(()=>{
    if(!live.current||!isSessionCurrent?.()||action.current!==work||!canAct?.()||dataRevision.current!==getSessionRevision?.()||scope.current||!snapshot.current.matches(row,'pending')||reviewFences.current.has(row.id)||refreshFences.current.has(row.id))throw Error('Context changed');
    dispatched=true;return client.rpc('game9k_review_funding_proposal',{p_proposal_id:row.id,p_expected_admin_id:user.id,p_approve:approve,p_reason:approve?null:reason}).abortSignal(work.signal);
   });
   if(!live.current||!isSessionCurrent?.()||action.current!==work)return;
   if(!isExpectedVoidWrite(result)){updateReviewFences(map=>map.set(row.id,{id:row.id,title:row.game_title,version:row.version,checked:false}));return}updateRefreshFences(map=>map.set(row.id,{id:row.id,title:row.game_title,version:row.version,expected:approve?'approved':'rejected'}));setNotice('success');await load();
  }catch{if(dispatched&&live.current&&isSessionCurrent?.()&&action.current===work)updateReviewFences(map=>map.set(row.id,{id:row.id,title:row.game_title,version:row.version,checked:false}))}finally{work.finish();if(action.current===work){action.current=null;locked.current=false;if(live.current&&isSessionCurrent?.())setBusy(false)}}
 }
 const query=search.trim().toLowerCase();
 const visibleRows=rows.filter(row=>(filter==='all'||row.status===filter)&&(!query||[row.game_title,row.studio_name,row.version].some(value=>typeof value==='string'&&value.toLowerCase().includes(query))));
 const slice=pageSlice(visibleRows,page),status={pending:t[7],approved:t[8],rejected:t[9]};
 function showProposal(id){
  if(!admin||loading||error||scope.current)return;
  const index=rows.findIndex(row=>row.id===id);if(index<0)return;
  setSearch('');setFilter('all');setPage(Math.floor(index/PAGE_SIZE)+1);setJump(id);
 }
 useEffect(()=>{
  if(!jump||loading||error)return;
  const target=[...(panelRef.current?.querySelectorAll('article[data-funding-proposal]')||[])].find(node=>node.dataset.fundingProposal===jump);
  if(target){target.focus();setJump(null)}
 },[jump,loading,error,page,filter,search,rows]);
 return <section className="studio-panel" ref={panelRef}><h2>{admin?t[18]:t[0]}</h2>{admin&&<><label>{t[22]}<select value={filter} onChange={e=>{setJump(null);setFilter(e.target.value);setPage(1)}}><option value="pending">{t[7]}</option><option value="approved">{t[8]}</option><option value="rejected">{t[9]}</option><option value="all">{t[23]}</option></select></label><label>{proposalSearch[lang][0]}<input type="search" maxLength={120} value={search} onChange={e=>{setJump(null);setSearch(e.target.value);setPage(1)}} /></label></>}{!admin&&<><p>{t[1]}</p>{gamesError&&<p className="studio-message studio-message--error" role="status">{gameReadiness[lang]}</p>}<form className="funding-proposal-form" onSubmit={submit}><label>{t[2]}<select required disabled={busy} value={game} onChange={e=>setGame(e.target.value)}><option value="">{t[19]}</option>{games.map(g=><option key={g.id} value={g.id}>{g.titolo} · {g.studio_name}</option>)}</select></label><label>{t[3]}<input required disabled={busy} maxLength={120} aria-invalid={duplicate||awaitingSubmit||undefined} aria-describedby={duplicate||awaitingSubmit ? duplicateId : undefined} value={version} onChange={e=>setVersion(e.target.value)} /></label>{(duplicate||awaitingSubmit)&&<p className="studio-message studio-message--info studio-form-wide" id={duplicateId} role="status">{awaitingSubmit?submitRefresh[lang]:t[28]}</p>}<label className="studio-form-wide">{t[4]}<textarea ref={descriptionRef} required disabled={busy} maxLength={3000} value={description} onChange={e=>setDescription(e.target.value)} /></label><button type="submit" disabled={busy||loading||error||uncertain||!gamesReady||dataRevision.current!==getSessionRevision?.()||duplicate||awaitingSubmit||!games.length}>{t[5]}</button></form><h3>{t[6]}</h3><label>{t[22]}<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}><option value="all">{t[23]}</option><option value="pending">{t[7]}</option><option value="approved">{t[8]}</option><option value="rejected">{t[9]}</option></select></label><label>{proposalSearch[lang][0]}<input type="search" maxLength={120} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} /></label></>}
 <button type="button" className="action-secondary" disabled={busy||loading} onClick={()=>void load()}>{t[27]}</button>
 {!admin&&submitWarnings.map(w=><p className="studio-message studio-message--info" role="status" key={w.id}><bdi>{w.title} · {w.submission_id} · {w.version} · {w.id}</bdi> — {submitRefresh[lang]}</p>)}
 {admin&&refreshWarnings.map(w=><p className="studio-message studio-message--info" role="status" key={w.id}><bdi>{w.title} · {w.version} · {w.id}</bdi> — {reviewRefresh[lang]} {status[w.expected]} <button type="button" className="action-secondary" disabled={loading||error||!rows.some(row=>row.id===w.id)} onClick={()=>showProposal(w.id)}>{proposalJump[lang]}<span className="sr-only"> — <bdi>{w.title} · {w.version} · {w.id}</bdi></span></button></p>)}
 {admin&&reviewWarnings.map(w=><p className="studio-message studio-message--info" role="status" key={w.id}><bdi>{w.title} · {w.version} · {w.id}</bdi> — {reviewUncertain[lang]} {w.searched&&w.checkedRevision===getSessionRevision?.()&&<span>{w.observedStatus ? <>{reviewObserved[lang][1]} {status[w.observedStatus]}</> : reviewObserved[lang][0]} </span>}<button type="button" className="action-secondary" disabled={loading||error||!rows.some(row=>row.id===w.id)} onClick={()=>showProposal(w.id)}>{proposalJump[lang]}<span className="sr-only"> — <bdi>{w.title} · {w.version} · {w.id}</bdi></span></button> <button type="button" disabled={!w.checked||w.checkedRevision!==getSessionRevision?.()||loading||busy||error} onClick={()=>{if(live.current&&canAct?.()&&!locked.current&&snapshot.current.ready()&&!scope.current&&!error&&reviewFences.current.get(w.id)?.checked&&reviewFences.current.get(w.id)?.checkedRevision===getSessionRevision?.())updateReviewFences(map=>{map.delete(w.id);return map})}}>{reviewUnlock[lang]}</button></p>)}
 {notice&&<p role="status" className="studio-message studio-message--info">{notice==='pending'?(submissionPending[lang]||submissionPending.en).proposal:notice==='unknown'&&!admin?<>{uncertainSubmission&&<><bdi>{uncertainSubmission.title} · {uncertainSubmission.id} · {uncertainSubmission.version}</bdi> — </>}{submitUncertain[lang]} {uncertainMatchCount!==null&&checkedRevisionRef.current===getSessionRevision?.()&&<span>{submitObserved[lang].replace('{count}',String(uncertainMatchCount))}</span>}</>:t[notice==='success'?16:17]} {notice==='unknown'&&<button type="button" disabled={loading||busy} onClick={()=>void load()}>{t[15]}</button>} {uncertain&&<button type="button" disabled={!checked||checkedRevisionRef.current!==getSessionRevision?.()||loading||busy||error||!gamesReady} onClick={()=>{if(checked&&checkedRef.current&&checkedRevisionRef.current===getSessionRevision?.()&&uncertainRef.current&&live.current&&canAct?.()&&!locked.current&&snapshot.current.ready()&&!scope.current&&!error&&gamesReady){checkedRef.current=false;uncertainRef.current=false;setUncertain(false);setUncertainSubmission(null);setUncertainMatchCount(null);setChecked(false);setNotice(null)}}}>{submitUnlock[lang]}</button>}</p>}{error&&<p role="status">{t[14]} {rows.length>0 && proposalStale[lang]} <button type="button" onClick={()=>void load()} disabled={loading}>{t[15]}</button></p>}{loading&&<p role="status">{listLoading[lang]} {rows.length>0 && proposalStale[lang]}</p>}
 {!loading&&!error&&dataRevision.current!==getSessionRevision?.()&&rows.length>0&&<p role="status">{proposalStale[lang]}</p>}
 {!loading&&!error&&dataRevision.current===getSessionRevision?.()&&!visibleRows.length&&<p>{query?proposalSearch[lang][1]:admin&&filter==='pending'?t[24]:filter!=='all'?proposalSearch[lang][1]:t[10]}</p>}{slice.items.map(row=><article key={row.id} className="studio-card" data-funding-proposal={row.id} tabIndex={-1}><h3><bdi>{row.game_title} · {row.version}</bdi></h3><p><bdi>{row.studio_name}</bdi> · {status[row.status]||row.status}</p><ProposalDate value={row.created_at} label={proposalDates[lang][0]} lang={lang} />{(row.status==='approved'||row.status==='rejected') && <ProposalDate value={row.reviewed_at} label={proposalDates[lang][1]} lang={lang} />}<p dir="auto">{row.description}</p>{row.rejection_reason&&<p dir="auto">{t[12]}: {row.rejection_reason}</p>}{!admin&&row.status==='rejected'&&row.studio_user_id===user.id&&games.some(g=>g.id===row.submission_id)&&<button type="button" disabled={busy||loading||error||!gamesReady||dataRevision.current!==getSessionRevision?.()} onClick={()=>useRejected(row)}>{t[20]}<span className="sr-only"> — <bdi>{row.game_title} · {row.version}</bdi></span></button>}{admin&&row.status==='pending'&&<><button type="button" disabled={busy||loading||error||dataRevision.current!==getSessionRevision?.()||reviewFences.current.has(row.id)||refreshFences.current.has(row.id)} onClick={()=>review(row,true)}>{t[11]}<span className="sr-only"> — <bdi>{row.game_title} · {row.version}</bdi></span></button><label>{t[12]}<textarea disabled={busy} maxLength={1000} value={reasons[row.id]||''} onChange={e=>setReasons({...reasons,[row.id]:e.target.value})} /></label><button type="button" disabled={busy||loading||error||dataRevision.current!==getSessionRevision?.()||reviewFences.current.has(row.id)||refreshFences.current.has(row.id)||!(reasons[row.id]||'').trim()} onClick={()=>review(row,false)}>{t[13]}<span className="sr-only"> — <bdi>{row.game_title} · {row.version}</bdi></span></button></>}</article>)}
 {slice.pages>1&&<nav className="studio-pagination" aria-label={st[30]}><button type="button" disabled={slice.current===1} onClick={()=>setPage(slice.current-1)}>{st[26]}</button><span>{st[28]} {slice.current} / {slice.pages}</span><button type="button" disabled={slice.current===slice.pages} onClick={()=>setPage(slice.current+1)}>{st[27]}</button></nav>}</section>;
}
