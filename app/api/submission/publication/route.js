import { readApiRequestJson } from '../../../../lib/api-request-json';
import { createClient } from '@supabase/supabase-js';
import { configFromEnv, manageSubmissionPR, compareCommits, findSubmissionPR } from '../../../../lib/github-app-pr';
import { verifyPublication } from '../../../../lib/publication-verification';
import { resolveSubmissionPR } from '../../../../lib/submission-pr-verifier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request) {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer [^\s]+$/.test(auth)) return Response.json({error:'Unauthorized'}, {status:401});
  let body;
  try { body = await readApiRequestJson(request); } catch { return Response.json({error:'Invalid request'}, {status:400}); }
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) return Response.json({error:'Invalid request'}, {status:400});
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({error:'Verification unavailable'}, {status:503});
  const token = auth.slice(7);
  const client = createClient(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:identity,error:authError} = await client.auth.getUser(token);
  if (authError || !identity.user) return Response.json({error:'Unauthorized'}, {status:401});
  // RLS makes the submission visible only to its studio owner or an admin.
  const {data:submission,error} = await client.from('game9k_submissions').select('id,status,titolo,url,img,desc,categoria').eq('id',body.id).maybeSingle();
  if (error) return Response.json({error:'Verification unavailable'}, {status:503});
  if (!submission) return Response.json({error:'Not found'}, {status:404});
  try {
    const config = configFromEnv(process.env);
    const result = await verifyPublication(submission, async s=>manageSubmissionPR(await resolveSubmissionPR(client,s,config,findSubmissionPR),config,'sync'), (merge,deployed)=>compareCommits(config,merge,deployed));
    return Response.json(result,{headers:{'Cache-Control':'no-store, max-age=0'}});
  } catch (error) {
    console.error('Publication verification failed:',error.message);
    return Response.json({error:'Verification unavailable'}, {status:503,headers:{'Cache-Control':'no-store, max-age=0'}});
  }
}
