'use client';
import Link from 'next/link';
import {useStudioNavigationGuard} from './studio-navigation-guard';

export default function SiteBrand() {
  const guard=useStudioNavigationGuard();
  return <Link onNavigate={event=>guard(event,'/')} className="brand" href="/" aria-label="Game9K – Trang chủ"><span aria-hidden="true">▶</span><span>GAME<b>9K</b></span></Link>;
}
