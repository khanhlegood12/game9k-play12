import FamilyDemo from '../family-demo/family-demo';

// Public visual preview only: FamilyDemo uses fictional in-memory state and
// neither reads nor writes family accounts, invitations, games or progress.
export const metadata = {title:'Gia đình · Xem thử – Game9K'};
export default function FamilyPreviewPage(){ return <FamilyDemo publicPreview />; }
