'use strict';
// OFFLINE PREVIEW ONLY. A database row and revision supplied here do not prove
// their origin, currentness, admin authorization, a claim or publication rights.
// Never connect this to GitHub writes or production routes as an authorization
// mechanism. The actual legacy claim remains intentionally blocked.
const {prepareStudioPublicationDraft}=require('./studio-catalog-publication-draft');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function previewMultilingualPublicationDraft({submission,metadata,expectedRevision,...snapshot}){
 if(!submission||typeof submission!=='object'||Array.isArray(submission)||!metadata||typeof metadata!=='object'||Array.isArray(metadata))throw Error('Invalid submission snapshot');
 if(!uuid.test(submission.id||'')||metadata.submission_id!==submission.id||submission.status!=='pending'||!uuid.test(expectedRevision||'')||metadata.review_revision!==expectedRevision)throw Error('Stale or mismatched review');
 let decision;
 if(metadata.reviewed_kind==='existing'){
  if(metadata.reviewed_category_name!==null||typeof metadata.reviewed_category_key!=='string'||metadata.reviewed_category_key!==submission.categoria)throw Error('Invalid existing decision');
  decision={kind:'existing',key:metadata.reviewed_category_key};
 }else if(metadata.reviewed_kind==='new'){
  if(typeof metadata.proposed_category!=='string'||!metadata.proposed_category.trim()||typeof metadata.reviewed_category_name!=='string'||!metadata.reviewed_category_name.trim()||typeof metadata.reviewed_category_key!=='string')throw Error('Invalid proposed decision');
  decision={kind:'new',key:metadata.reviewed_category_key,name:metadata.reviewed_category_name};
 }else throw Error('Unreviewed category');
 if(metadata.language==='en'&&metadata.local_description!==null)throw Error('Invalid English-only submission');
 const source={id:submission.id,titolo:submission.titolo,url:submission.url,img:submission.img,english:submission.desc,language:metadata.language,localDescription:metadata.local_description};
 return prepareStudioPublicationDraft({...snapshot,submission:source,decision});
}
module.exports={previewMultilingualPublicationDraft};
