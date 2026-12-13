import {notFound} from 'next/navigation';
import Demo from './studio-submission-demo';
export const dynamic='force-dynamic';
export const metadata={title:'Studio form prototype · Game9K'};
export default function Page(){
 if(process.env.NODE_ENV!=='development'||process.env.VERCEL_ENV==='production'||process.env.STUDIO_SUBMISSION_DEMO!=='1')notFound();
 return <Demo/>;
}
