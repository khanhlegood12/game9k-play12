import StudioHeader from '../components/studio-header';
import StudioDirectory from '../components/studio-directory';
import '../components/studio.css';
export const metadata={title:'Studios – Game9K'};
export default function Page(){return <main className="studio-page"><StudioHeader showNotice={false}/><StudioDirectory/></main>}
