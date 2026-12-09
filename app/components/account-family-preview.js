'use client';
import Link from 'next/link';
import {useLanguage} from './language';
import translations from '../../data/account-family-preview-translations.json';

// This is a link to a fictional demo, not a family relationship or consent.
export default function AccountFamilyPreview(){
 const {lang}=useLanguage(),t=translations[lang];
 return <section className="studio-panel account-family-preview" aria-labelledby="account-family-preview-heading"><h2 id="account-family-preview-heading">{t.title}</h2><p>{t.description}</p><Link href="/family/">{t.link}</Link></section>;
}
