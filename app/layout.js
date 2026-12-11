import './globals.css';
import { LanguageProvider } from './components/language';
import SiteFooter from './components/site-footer';
import { StudioNavigationProvider } from './components/studio-navigation-guard';

export const metadata = {
  title: 'Game9K – Trò chơi miễn phí',
  description: 'Chơi game miễn phí ngay trên trình duyệt cùng Game9K.',
};

export default function RootLayout({ children }) {
  return <html lang="vi" dir="ltr"><body><LanguageProvider><StudioNavigationProvider>{children}<SiteFooter /></StudioNavigationProvider></LanguageProvider></body></html>;
}
