import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
import AccountHero from '../components/account-hero';
import AccountFamilyPreview from '../components/account-family-preview';
export const metadata = { title: 'Tài khoản – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader showNotice={false} /><AccountHero /><StudioClient mode="account" /><AccountFamilyPreview /></main>; }
