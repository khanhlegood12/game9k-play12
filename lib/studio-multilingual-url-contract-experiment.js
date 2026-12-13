'use strict';
// UNWIRED restrictive common subset, not a universal HTTPS URL parser and not
// an SSRF/host ownership check. Changing accepted Studio URLs needs review.
const {isStudioInputUrl}=require('./submission-url');
function isMultilingualUrlContractExperiment(value){
 if(typeof value!=='string'||value.length>2048||!/^https:\/\/[\x21-\x7e]+$/.test(value)||value.includes('\\'))return false;
 const authority=value.slice(8).split(/[/?#]/,1)[0],parts=authority.split(':');
 if(parts.length>2)return false;const host=parts[0],port=parts[1];
 if(host.length>253||!host)return false;const labels=host.split('.');
 if(labels.length<2||labels.some(label=>/^xn--/i.test(label)||!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))||!/^[A-Za-z]{2,63}$/.test(labels.at(-1)))return false;
 if(port!==undefined&&(!/^[0-9]{1,5}$/.test(port)||Number(port)<1||Number(port)>65535))return false;
 return isStudioInputUrl(value);
}
module.exports={isMultilingualUrlContractExperiment};
