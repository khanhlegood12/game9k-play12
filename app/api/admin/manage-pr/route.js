import { readApiRequestJson } from '../../../../lib/api-request-json';
import { createClient } from '@supabase/supabase-js';
import { configFromEnv, manageSubmissionPR } from '../../../../lib/github-app-pr';
import { isCanonicalPRUrl } from '../../../../lib/studio-pr-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request) {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer [^\s]+$/.test(auth)) return Response.json({error:'Bạn cần đăng nhập.'},{status:401});
  let body;
  try { body = await readApiRequestJson(request); } catch { return Response.json({error:'Yêu cầu không hợp lệ.'},{status:400}); }
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id) || !['sync','merge','close'].includes(body.action)) return Response.json({error:'Yêu cầu không hợp lệ.'},{status:400});
  if (!isCanonicalPRUrl(body.expectedUrl)) return Response.json({error:'Hãy tải lại và kiểm tra PR trước khi tiếp tục.'},{status:400});
  if (body.action === 'close' && (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.trim().length > 1000)) return Response.json({error:'Cần nhập lý do từ chối.'},{status:400});
  if (body.action === 'merge' && body.note != null && (typeof body.note !== 'string' || body.note.trim().length > 1000)) return Response.json({error:'Ghi chú duyệt không hợp lệ.'},{status:400});
  if (body.action === 'merge' && (typeof body.sha !== 'string' || !/^[0-9a-f]{40}$/i.test(body.sha))) return Response.json({error:'Hãy cập nhật và kiểm tra PR trước khi merge.'},{status:400});
  let config;
  try { config = configFromEnv(process.env); } catch { return Response.json({error:'GitHub App chưa được cấu hình.'},{status:503}); }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({error:'Supabase chưa được cấu hình.'},{status:503});
  const token=auth.slice(7);
  const client=createClient(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:identity,error:authError}=await client.auth.getUser(token);
  if (authError || !identity.user) return Response.json({error:'Phiên đăng nhập không hợp lệ.'},{status:401});
  const {data:admin,error:adminError}=await client.rpc('game9k_is_admin');
  if (adminError || admin !== true) return Response.json({error:'Không có quyền admin.'},{status:403});
  const {data:submission,error:readError}=await client.rpc('game9k_admin_submissions').select(body.action === 'merge' ? 'id,status,pr_url,categoria,titolo,url,img,desc' : 'id,status,pr_url').eq('id',body.id).maybeSingle();
  if (readError || !submission?.pr_url || !['pr_open','pr_merged','pr_closed'].includes(submission.status)) return Response.json({error:'Không tìm thấy PR của hồ sơ.'},{status:404});
  // Bind every action to the PR shown to the admin; two PRs may share a head SHA.
  if (submission.pr_url !== body.expectedUrl) return Response.json({error:'PR đã thay đổi; hãy tải lại trước khi tiếp tục.'},{status:409});
  // Check database synchronization before any GitHub mutation. A later database
  // failure can still happen; the user can retry the same action to reconcile it.
  const {error:preflightError}=await client.rpc('game9k_sync_submission_pr_with_note',{submission_id:body.id,pull_url:submission.pr_url,new_status:submission.status,reason:null,approval_note:null});
  if (preflightError) return Response.json({error:'Chưa thể đồng bộ Supabase; PR chưa được thay đổi. Kiểm tra migration và thử lại.'},{status:503});
  try {
    const result=await manageSubmissionPR(submission,config,body.action,body.sha,identity.user.id,body.action === 'close' ? body.reason.trim() : (body.note || '').trim());
    const reason = body.action === 'close' && result.status === 'pr_closed' ? body.reason.trim() : null;
    const {error}=await client.rpc('game9k_sync_submission_pr_with_note',{submission_id:body.id,pull_url:result.url,new_status:result.status,reason,approval_note:body.action === 'merge' && result.status === 'pr_merged' ? (body.note || '').trim() || null : null});
    if (error) throw new Error('Could not synchronize PR status');
    return Response.json(result);
  } catch (error) {
    console.error('Submission PR management failed:',error.message);
    return Response.json({error:'Không thể thực hiện hoặc đồng bộ PR. Hãy kiểm tra PR trên GitHub và cập nhật trạng thái trước khi thử lại.'},{status:502});
  }
}
