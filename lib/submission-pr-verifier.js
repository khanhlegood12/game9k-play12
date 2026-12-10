'use strict';
// Do not trust discovery alone: bind the PR to the exact stored URL and status.
// The database RPC checks ownership/admin membership, and a changed row fails.
async function resolveSubmissionPR(client, submission, config, find) {
 const url=await find(submission.id,config);
 const {data,error}=await client.rpc('game9k_submission_pr_matches',{p_id:submission.id,p_status:submission.status,p_url:url});
 if(error||data!==true)throw Error('Submission PR unavailable or changed');
 return {...submission,pr_url:url};
}
module.exports={resolveSubmissionPR};
