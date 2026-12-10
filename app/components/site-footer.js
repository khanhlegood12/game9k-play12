'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from './language';
import SiteBrand from './site-brand';
import translations from '../../data/footer-translations.json';
import familyPreview from '../../data/family-public-preview-translations.json';
import studioDirectory from '../../data/studio-profile-directory-translations.json';

const routes = ['/', '/about/', '/whitepaper/', '/funding/', '/studio/', '/admin/review/', '/account/'];

export default function SiteFooter() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const normalize = path => path === '/' ? path : path?.replace(/\/+$/, '');
  const labels = translations[lang];
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <SiteBrand />
      <nav className="footer-nav" aria-label={labels[7]}>
        <p className="footer-nav-label">{labels[7]}</p>
        <div className="footer-links">{routes.map((href, index) => <Link href={href} key={href} aria-current={normalize(pathname) === normalize(href) ? 'page' : undefined}>{labels[index]}</Link>)}<Link href="/studios/" aria-current={normalize(pathname) === normalize('/studios/') ? 'page' : undefined}>{studioDirectory[lang][0]}</Link><Link href="/family/" aria-current={normalize(pathname) === normalize('/family/') ? 'page' : undefined}>{familyPreview[lang].nav}</Link></div>
      </nav>
    </div>
  </footer>;
}
