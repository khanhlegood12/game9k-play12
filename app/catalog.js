'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import groups from '../data/categories.json';
import games from '../data/games.json';
import translations from '../data/translations.json';
import viDescriptions from '../data/descriptions-vi.json';
import englishDescriptions from '../data/descriptions-en.json';
import multilingualDescriptions from '../data/descriptions-multilingual.json';
import fallbackNotices from '../data/description-fallback-notices.json';
import emptyMessages from '../data/catalog-empty-translations.json';
import { pageSizeForGrid } from '../lib/catalog-pagination';
import { translatedGameDescription, sourceDescriptionLanguage } from '../lib/game-description';
import { useLanguage } from './components/language';
import SiteHeader from './components/site-header';





function CategoryRow({ title, items, card, labels, onShowAll }) {
  const row = useRef(null);
  const scroll = direction => {
    const el = row.current;
    if (el) el.scrollBy({ left: direction * Math.max(200, el.clientWidth * 0.8), behavior: 'smooth' });
  };
  return <section className="category-row" aria-label={title}>
    <div className="category-row-heading"><h2>{title}</h2><div className="category-arrows">
      <button type="button" onClick={() => scroll(-1)} aria-label={`${labels[9]}: ${title}`}>‹</button>
      <button type="button" onClick={() => scroll(1)} aria-label={`${labels[10]}: ${title}`}>›</button>
    </div></div>
    <div className="category-scroll" ref={row} tabIndex={0} aria-label={title}>
      {items.map(card)}
      {items.length > 0 && <button type="button" className="show-all" onClick={onShowAll}>{labels[7]}</button>}
    </div>
  </section>;
}

export default function Catalog({ categoryIndex = '' }) {
  const router = useRouter();
  const { lang } = useLanguage();
  const [query, setQuery] = useState('');
  const category = String(categoryIndex || '');
  const [pageSize, setPageSize] = useState(4);
  const gridRef = useRef(null);
  const dialogRef = useRef(null);
  const [page, setPage] = useState(1);
  const [game, setGame] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [recent, setRecent] = useState([]);
  const t = translations[lang];
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('playcombo-next-recent') || '[]');
      if (Array.isArray(stored)) setRecent(stored.filter(url => typeof url === 'string').slice(0, 10));
    } catch {}
  }, []);
  useEffect(() => { setPage(1); }, [query, category, pageSize]);
  const showGrid = Boolean(category || query.trim());
  useEffect(() => {
    const grid = gridRef.current;
    if (!showGrid || !grid) return;
    const update = () => {
      const size = pageSizeForGrid(window.getComputedStyle(grid).gridTemplateColumns);
      setPageSize(size);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [showGrid]);
  useEffect(() => {
    if (!game) return;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    dialog?.querySelector('button')?.focus();
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setGame(null);
        setPlaying(false);
      } else if (event.key === 'Tab' && dialog) {
        const controls = Array.from(dialog.querySelectorAll('button:not(:disabled), iframe, a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
        if (!controls.length) { event.preventDefault(); return; }
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, [game]);
  const filtered = useMemo(() => {
    const group = groups.find(x => String(x.index) === category);
    const term = query.trim().toLocaleLowerCase();
    return games.filter(g => (!group || group.keys.includes((g.categoria || '').toLowerCase())) && (!term || (g.titolo || '').toLocaleLowerCase().includes(term)));
  }, [category, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const recentGames = recent.map(url => games.find(g => g.url === url)).filter(Boolean);
  function selectCategory(index) {
    const group = groups.find(item => String(item.index) === String(index));
    router.push(group ? `/${group.slug}/` : '/');
  }
  const translatedDescription = translatedGameDescription(game, lang, viDescriptions, multilingualDescriptions, englishDescriptions);
  function openGame(g) { setGame(g); setPlaying(false); }
  function playGame() {
    const updated = [game.url, ...recent.filter(url => url !== game.url)].slice(0, 10);
    setRecent(updated); try { localStorage.setItem('playcombo-next-recent', JSON.stringify(updated)); } catch {}
    setPlaying(true);
  }
  function card(g, i) {
    return <button className="game-card" type="button" key={`${g.url}-${i}`} onClick={() => openGame(g)}>
      {/* Game artwork is hosted by the original provider. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={g.img} alt="" loading="lazy" /><span>{g.titolo}</span>
    </button>;
  }
  return <main className="catalog-page">
    <SiteHeader />
    <div className="catalog-masthead">
    <section className="intro"><h1>{t[0]}</h1><p>{t[1]}</p></section>
    <section className="controls" aria-label={t[4]}>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t[2]} aria-label={t[2]} type="search" />
      <select value={category} onChange={e => selectCategory(e.target.value)} aria-label={t[4]}><option value="">{t[4]}</option>{groups.map(group => <option key={group.index} value={group.index}>{t[13][group.index]}</option>)}</select>
    </section>
    </div>
    {recentGames.length > 0 && !query && !category && <section className="recent"><h2>{t[5]}</h2><div className="recent-list">{recentGames.map(card)}</div></section>}
    {showGrid ? <section className="catalog" aria-label={t[0]}><div className="catalog-header"><h2>{category ? t[13][Number(category)] : t[0]}</h2><span>{filtered.length}</span></div>
      <div className="game-grid" ref={gridRef}>{filtered.slice((page - 1) * pageSize, page * pageSize).map(card)}</div>
      {filtered.length === 0 && <p className="catalog-empty" role="status">{emptyMessages[lang]}</p>}
      {pages > 1 && <nav className="pagination"><button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} aria-label={t[11]}>‹</button><span>{page} / {pages}</span><button type="button" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages} aria-label={t[12]}>›</button></nav>}
    </section> : <div className="category-list">
      {groups.filter(group => !category || String(group.index) === category).map(group => <CategoryRow key={group.index} title={t[13][group.index]} labels={t}
        items={games.filter(g => group.keys.includes((g.categoria || '').toLowerCase()))} card={card}
        onShowAll={() => selectCategory(group.index)} />)}
    </div>}
    {game && <div className="overlay" onClick={() => { setGame(null); setPlaying(false); }}><section ref={dialogRef} className="dialog" role="dialog" aria-modal="true" aria-label={game.titolo} onClick={e => e.stopPropagation()}><button className="close" onClick={() => { setGame(null); setPlaying(false); }} aria-label={t[8]}>×</button>{playing ? <iframe title={game.titolo} src={game.url} allowFullScreen referrerPolicy="no-referrer" /> : <div className="game-info"><img className="game-info-art" src={game.img} alt="" /><h2>{game.titolo}</h2>{!translatedDescription && <p className="translation-notice">{fallbackNotices[lang]}</p>}<p lang={translatedDescription ? lang : sourceDescriptionLanguage(game, englishDescriptions)} dir="auto">{translatedDescription || game.desc}</p><button className="play" onClick={playGame}>{t[6]}</button></div>}</section></div>}
  </main>;
}
