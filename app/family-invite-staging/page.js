import {notFound} from 'next/navigation';
import {isFamilyStagingAvailable} from '../../lib/family-staging-gate';
import StagingInvitation from './staging-invitation';
// No production route: explicit write opt-in and an independently controlled,
// non-production Supabase project are both required.
export const dynamic='force-dynamic';
export default function Page(){
 if(process.env.FAMILY_PROGRESS_STAGING_WRITES!=='1'||!isFamilyStagingAvailable({nodeEnv:process.env.NODE_ENV,vercelEnv:process.env.VERCEL_ENV,stagingEnabled:process.env.FAMILY_PROGRESS_STAGING,url:process.env.NEXT_PUBLIC_SUPABASE_URL,stagingUrl:process.env.FAMILY_PROGRESS_STAGING_URL}))notFound();
 return <StagingInvitation />;
}
