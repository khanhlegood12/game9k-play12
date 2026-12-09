import {notFound} from 'next/navigation';
import {isFamilyStagingAvailable} from '../../lib/family-staging-gate';
import StagingAccount from './staging-account';
// Development + explicitly named isolated Supabase project only. Never bind this
// diagnostic to the production project, even from a developer's local server.
export const dynamic='force-dynamic';
export default function Page(){
 if(!isFamilyStagingAvailable({nodeEnv:process.env.NODE_ENV,vercelEnv:process.env.VERCEL_ENV,stagingEnabled:process.env.FAMILY_PROGRESS_STAGING,url:process.env.NEXT_PUBLIC_SUPABASE_URL,stagingUrl:process.env.FAMILY_PROGRESS_STAGING_URL}))notFound();
 return <StagingAccount />;
}
