'use client';
// Local projection to demonstrate the requested product rule. This is not
// authorization, a real public endpoint, a persistence layer or privacy proof.
import {useEffect,useRef} from 'react';
import copy from '../../lib/gamehub-visitor-preview-copy';
export default function VisitorPreview({profile,items,labels,lang}){
 const t=copy[lang]||copy.en,heading=useRef(null),reviews=items.filter(item=>item.rating>0);
 useEffect(()=>{heading.current?.focus()},[]);
 return <section className="hub-visitor-preview" aria-labelledby="hub-visitor-title">
  <h1 id="hub-visitor-title" tabIndex={-1} ref={heading}>{t.title}</h1><p className="hub-hint">{t.intro}</p>
  {profile.isPublic?<><section className="hub-visitor-profile" aria-labelledby="hub-visitor-profile-title"><h2 id="hub-visitor-profile-title">{t.publicTitle}</h2><h3><bdi dir="auto">{profile.name}</bdi></h3><p><bdi dir="ltr">@{profile.username}</bdi></p><p>{labels[profile.role]}</p>{profile.bio&&<p className="hub-bio">{profile.bio}</p>}<p className="hub-hint">{labels.declared}</p></section>
  <section className="hub-visitor-games" aria-labelledby="hub-visitor-games-title"><h2 id="hub-visitor-games-title">{t.gamesTitle}</h2>{items.length?<ul>{items.map(item=><li key={item.url}><bdi dir="auto">{item.game.titolo}</bdi> · {labels[item.status]}</li>)}</ul>:<p>{t.emptyGames}</p>}</section></>:<section className="hub-visitor-private" aria-labelledby="hub-visitor-private-title"><h2 id="hub-visitor-private-title">{t.privateTitle}</h2><p>{t.privateHelp}</p></section>}
  <section className="hub-visitor-reviews" aria-labelledby="hub-visitor-reviews-title"><h2 id="hub-visitor-reviews-title">{t.reviewsTitle}</h2>{reviews.length?<div className="hub-reviews">{reviews.map(item=><article key={item.url}><h3><bdi dir="auto">{item.game.titolo}</bdi></h3><p>{t.author}: <bdi dir="auto">{profile.name}</bdi></p><p className="hub-stars" aria-label={`${item.rating} / 5`}>{'★'.repeat(item.rating)}{'☆'.repeat(5-item.rating)}</p>{item.opinion&&<p className="hub-bio">{item.opinion}</p>}</article>)}</div>:<p>{t.emptyReviews}</p>}</section>
 </section>;
}
