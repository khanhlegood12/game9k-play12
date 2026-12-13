'use strict';
// Fictional/in-process prototype: caller must independently authenticate the
// admin, claim the row, pin a trusted Git commit and fetch the metadata from
// the database. Never use user-submitted copies as authority. Not wired.
const {prepareStudioPublicationDraft}=require('./studio-catalog-publication-draft');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function prepareClaimedPublicationDraft({submission,details,...snapshot}){
 if(!submission||typeof submission!=='object'||Array.isArray(submission)||!details||typeof details!=='object'||Array.isArray(details))throw Error('Invalid claimed submission');
 if(!uuid.test(submission.id||'')||details.submission_id!==submission.id||!uuid.test(details.review_revision||'')||details.category_reviewed!==true||!['pr_creating','pr_open'].includes(submission.status))throw Error('Unreviewed or mismatched submission');
 let decision;
 if(details.reviewed_category_name===null){decision={kind:'existing',key:submission.categoria}}
 else{
  if(typeof details.reviewed_category_name!=='string'||!details.reviewed_category_name.trim()||typeof details.proposed_category!=='string'||!details.proposed_category.trim())throw Error('Invalid new category review');
  decision={kind:'new',key:submission.categoria,name:details.reviewed_category_name};
 }
 if(details.language==='en'&&details.local_description!==null)throw Error('Invalid English-only submission');
 const source={id:submission.id,titolo:submission.titolo,url:submission.url,img:submission.img,english:submission.desc,language:details.language,localDescription:details.local_description};
 return prepareStudioPublicationDraft({...snapshot,submission:source,decision});
}

// This checks exact content and paths only. The caller must also validate the
// commit ancestry, PR head, repo, authorizations and SHA using immutable GitHub
// responses. Never apply a branch based on this check alone.
function verifyClaimedPublicationDraft(expected, changedFiles){
 if(!expected||typeof expected!=='object'||Array.isArray(expected)||!Array.isArray(changedFiles))throw Error('Invalid publication files');
 const paths=Object.keys(expected).sort();
 if(changedFiles.length!==paths.length||changedFiles.some(f=>!f||typeof f.path!=='string'||typeof f.content!=='string'))throw Error('Unexpected publication files');
 const actual=new Map();for(const f of changedFiles){if(actual.has(f.path))throw Error('Duplicate publication path');actual.set(f.path,f.content)}
 if(paths.some(path=>!actual.has(path)||actual.get(path)!==expected[path]))throw Error('Publication content changed');
 return true;
}
module.exports={prepareClaimedPublicationDraft,verifyClaimedPublicationDraft};
