import fs from 'node:fs';
import path from 'node:path';
import {extractGames} from '../../scripts/catalog-maintenance';
import {buildGamehubDemoCatalog} from '../../lib/gamehub-demo-catalog';
import ProfileDemo from './profile-demo';
// This public preview is not an account page. noindex is advisory, not access control.
export const metadata={title:'GameHub profile demo – Game9K',robots:{index:false,follow:false,nocache:true}};
// Static preview only. Build from the checked-in local catalogs, never IGDB.
// This is not an authoritative registry or a durable game identity.
export default function Page(){
 const root=process.cwd(),files=['index.html',...fs.readdirSync(path.join(root,'src')).filter(name=>name.endsWith('.html')).sort().map(name=>path.join('src',name))];
 const games=buildGamehubDemoCatalog(files.flatMap(file=>{const rows=extractGames(fs.readFileSync(path.join(root,file),'utf8'));if(!rows.length)throw Error(`No games found in ${file}`);return rows})).map(({titolo,url})=>({titolo,url}));
 return <ProfileDemo games={games}/>;
}
