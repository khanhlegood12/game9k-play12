import {readBoundedJson} from '../_shared/bounded-json.ts';
// Do not accept a status or PR URL from the caller. The canonical application
// authenticates the caller and independently checks the exact PR on GitHub.
const origin='https://game9k-play.vercel.app';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUrl=/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/;
const statuses=['pr_open','pr_closed','pr_merged'];
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
function reply(body,status=200){return Response.json(body,{status,headers:cors});}
async function handle(request,env,fetcher=fetch){
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(request.method!=='POST')return reply({error:'Invalid method'},405);
  const auth=request.headers.get('authorization') || '';
  if(!/^Bearer [^\s]+$/.test(auth))return reply({error:'Unauthorized'},401);
  let body;try{body=await readBoundedJson(request);}catch{return reply({error:'Invalid request'},400);}
  if(!body || typeof body.id!=='string' || !uuid.test(body.id))return reply({error:'Invalid request'},400);
  const url=env('SUPABASE_URL'), key=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!url || !key)return reply({error:'Reconciliation unavailable'},503);
  try{
    const response=await fetcher(`${origin}/api/submission/reconcile/`,{method:'POST',headers:{authorization:auth,'content-type':'application/json'},body:JSON.stringify({id:body.id,protocol:2}),redirect:'error',signal:AbortSignal.timeout(45000)});
    if(!response.ok)return reply({error:'Reconciliation unavailable'},response.status===401?401:response.status===404?404:503);
    const result=await readBoundedJson(response);
    if(!statuses.includes(result?.status) || !statuses.includes(result?.previousStatus) || !/^[a-f0-9]{64}$/.test(result?.nonce || '') || !/^[a-f0-9]{64}$/.test(result?.digest || '') || Object.hasOwn(result,'url'))throw new Error('Invalid PR response');
    // Read the stored URL with the server-only role after the app authorized the
    // requester. The digest ties that exact URL to the GitHub observation; the
    // SQL update below fences a concurrent URL or status change.
    const lookup=await fetcher(`${url}/rest/v1/game9k_submissions?select=pr_url&id=eq.${body.id}&limit=1`,{headers:{apikey:key,authorization:`Bearer ${key}`},redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!lookup.ok)throw new Error('Could not read submission');
    const rows=await readBoundedJson(lookup);
    if(!Array.isArray(rows)||rows.length!==1||!validUrl.test(rows[0]?.pr_url || ''))throw new Error('Invalid stored PR');
    const pullUrl=rows[0].pr_url;
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${result.nonce}:${pullUrl}`));
    const digest=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
    if(digest!==result.digest)throw new Error('Submission PR changed');
    const stored=await fetcher(`${url}/rest/v1/rpc/game9k_reconcile_submission`,{method:'POST',headers:{apikey:key,authorization:`Bearer ${key}`,'content-type':'application/json'},body:JSON.stringify({p_submission_id:body.id,p_pull_url:pullUrl,p_previous_status:result.previousStatus,p_new_status:result.status}),redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!stored.ok)throw new Error('Could not reconcile state');
    return reply({status:result.status});
  }catch(error){console.error('Submission reconciliation failed:',error.message);return reply({error:'Reconciliation unavailable'},503);}
}
export {handle};
if(typeof Deno!=='undefined')Deno.serve(request=>handle(request,name=>Deno.env.get(name)));
