'use strict';
// Synthetic route files plus the checked-in fixed configuration used by the
// experimental inventory. This is not a complete real GitHub tree.
const fs=require('node:fs');
function fictionalRouteFiles(){
 return {...Object.fromEntries(['next.config.mjs','vercel.json','package.json','package-lock.json','scripts/prepare-next.js','scripts/catalog-maintenance.js'].map(p=>[p,fs.readFileSync(p,'utf8')])),
  'app/[category]/page.js':'// fictional category route\n','app/studio/page.js':'// fictional studio route\n','app/admin/review/page.js':'// fictional admin route\n','app/api/x/route.js':'// fictional API route\n','app/family/page.js':'// fictional family route\n','app/about/page.js':'// fictional about route\n','app/funding/page.js':'// fictional funding route\n','app/studios/page.js':'// fictional studios route\n','app/whitepaper/page.js':'// fictional whitepaper route\n'};
}
module.exports={fictionalRouteFiles};
