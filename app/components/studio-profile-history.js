'use client';
import {useEffect,useState} from 'react';
import {createStudioLoadScope} from '../../lib/studio-load-scope';
import copy from '../../data/studio-profile-history-translations.json';
import extra from '../../data/studio-profile-extra-translations.json';
import feedback from '../../data/studio-profile-history-feedback.json';
import {validateProfileHistoryPage} from '../../lib/studio-profile-history-integrity';
const labels={created:0,updated:1,submitted:2,approved:3,rejected:4,suspended:5,restored:2};
export default function StudioProfileHistory({client,id,lang,descriptionId}){
 const t=copy[lang],x=extra[lang],[open,setOpen]=useState(false),[page,setPage]=useState(0),[result,setResult]=useState(null),[retry,setRetry]=useState(0);
 const current=result && result.id===id && result.page===page && result.retry===retry;
 const loading=!current,rows=current?result.rows:[],error=current&&result.error;
 useEffect(()=>{if(!open)return;let alive=true;const scope=createStudioLoadScope();
  (async()=>{try{const result=validateProfileHistoryPage(await scope.wait(()=>client.from('game9k_studio_profile_history').select('id,action,actor_id,reason,created_at').eq('profile_id',id).order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*8,page*8+7).abortSignal(scope.signal)));if(!alive)return;if(result.error||!Array.isArray(result.data)||result.data.length>8)throw Error('Unavailable');setResult({id,page,retry,rows:result.data,error:false})}catch{if(alive)setResult({id,page,retry,rows:[],error:true})}finally{scope.finish()}})();return()=>{alive=false;scope.cancel();scope.finish()};
 },[client,id,open,page,retry]);
 return <details onToggle={e=>{setResult(null);setOpen(e.currentTarget.open)}}><summary aria-describedby={descriptionId}>{t[6]}</summary>{open&&<>{loading?<p role="status">…</p>:error?<p role="status">{feedback[lang].error} <button type="button" aria-describedby={descriptionId} onClick={()=>setRetry(n=>n+1)}>{x[2]}</button></p>:!rows.length?<p role="status">{page===0?t[7]:feedback[lang].emptyPage}</p>:<ul>{rows.map(r=><li key={r.id}><span>{r.action==='restored'?x[1]:(t[labels[r.action]]||r.action)}</span> · <bdi>{r.actor_id||t[8]}</bdi>{r.created_at&&!Number.isNaN(Date.parse(r.created_at))&&<> · <time dateTime={r.created_at}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(r.created_at))} UTC</time></>}{r.reason&&<p>{t[12]} <span dir="auto">{r.reason}</span></p>}</li>)}</ul>}<nav className="studio-pagination" aria-label={t[6]} aria-describedby={descriptionId}><button type="button" aria-describedby={descriptionId} disabled={loading||page===0} onClick={()=>setPage(page-1)}>{x[3]}</button><span aria-live="polite">{page+1}</span><button type="button" aria-describedby={descriptionId} disabled={loading||error||rows.length<8} onClick={()=>setPage(page+1)}>{x[4]}</button></nav></>}</details>;
}
