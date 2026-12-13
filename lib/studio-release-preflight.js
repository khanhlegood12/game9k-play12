'use strict';
// Read-only diagnostics for human review, not a migration/deployment gate or
// evidence that every production invariant holds. Input is schema metadata
// returned by supabase/preflight/studio_release_readonly.sql, never user rows.
const crypto=require('node:crypto');
function expectedLinkSourceSha256(migration){
 if(typeof migration!=='string'||migration.length>100000)throw Error('Invalid migration');
 const matches=[...migration.matchAll(/create\s+or\s+replace\s+function\s+public\.game9k_link_submission_profile\s*\(\s*\)[\s\S]*?\bas\s+\$\$([\s\S]*?)\$\$/gi)];
 if(matches.length!==1)throw Error('Invalid migration');
 return crypto.createHash('sha256').update(matches[0][1],'utf8').digest('hex');
}
function checkStudioReleasePreflight(inventory,migration){
 const digest=expectedLinkSourceSha256(migration),problems=[];
 if(!inventory||typeof inventory!=='object'||Array.isArray(inventory)||inventory.format!==1)return {result:'blocked',problems:['metadata_unavailable']};
 const checks=[['submission_table',true,'submission_table_missing'],['profile_table',true,'profile_table_missing'],['link_trigger',true,'profile_link_trigger_missing_or_disabled'],['link_security_definer',true,'profile_link_security_definer_mismatch'],['link_fixed_search_path',true,'profile_link_search_path_mismatch'],['link_source_sha256',digest,'profile_link_source_mismatch'],['authenticated_table_select',false,'submission_table_select_not_restricted'],['authenticated_pr_url_select',false,'submission_pr_url_select_not_restricted'],['submission_rls',true,'submission_rls_disabled'],['admin_read_function',true,'admin_read_function_missing'],['details_draft_table',false,'unexpected_draft_details_table']];
 for(const [field,expected,problem] of checks)if(inventory[field]!==expected)problems.push(problem);
 // This recognizes only two prerequisite migrations. It cannot assert that the
 // new category flow, PostgREST, external routes or GitHub authorization work.
 return {result:problems.length?'blocked':'prerequisites_match_only',problems};
}
module.exports={expectedLinkSourceSha256,checkStudioReleasePreflight};
