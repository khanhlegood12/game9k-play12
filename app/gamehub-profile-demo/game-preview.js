'use client';
// Fictional, in-memory detail view. This is not the real game dialog or a
// source of authoritative game identities, accounts, or public reviews.
import {useEffect,useMemo,useRef,useState} from 'react';
import SampleReportDemo from './sample-report-demo';
import translations from '../../lib/gamehub-preview-translations';

const words={
 ...translations.game,
 vi:{title:'Trang game mẫu',intro:'Đây là bản xem thử trong hồ sơ, không phải trang game thật. Không nhập thông tin cá nhân; trạng thái và đánh giá chỉ tồn tại trong phiên này.',search:'Tìm game để xem',pick:'Game đang xem',limit:'Tối đa 50 lựa chọn, bao gồm game đang xem. Nhập tên để tìm game khác.',own:'Trạng thái và đánh giá mẫu của bạn',missing:'Bạn chưa thêm game này vào hồ sơ mẫu.',status:'Trạng thái',rating:'Đánh giá sao',unrated:'Chưa chấm sao',add:'Thêm trạng thái hoặc đánh giá mẫu',edit:'Sửa trạng thái hoặc đánh giá mẫu',played:'Đã chơi',playing:'Đang chơi',planned:'Muốn chơi',dropped:'Đã bỏ',saved:'Đã cập nhật bản mẫu trong phiên này.',noMatches:'Không tìm thấy game phù hợp; game hiện tại vẫn được chọn.'},
 en:{title:'Sample game page',intro:'This is a profile preview, not a real game page. Do not enter personal information; statuses and reviews exist only in this session.',search:'Search for a game',pick:'Game being viewed',limit:'Up to 50 choices, including the current game. Type a name to find another game.',own:'Your sample status and review',missing:'You have not added this game to the sample profile.',status:'Status',rating:'Rating',unrated:'Not rated',add:'Add a sample status or review',edit:'Edit sample status or review',played:'Played',playing:'Playing',planned:'Plan to play',dropped:'Dropped',saved:'Sample updated for this session.',noMatches:'No matching games; the current game remains selected.'}
};
export default function GamePreview({catalog,records,lang,selectedUrl,onSelect,onEdit,message}){
 const t=words[lang]||words.en,[query,setQuery]=useState(''),heading=useRef(null);
 const selected=useMemo(()=>catalog.find(game=>game.url===selectedUrl),[catalog,selectedUrl]);
 const options=useMemo(()=>{const term=query.trim().toLocaleLowerCase(),matches=catalog.filter(game=>game.url!==selectedUrl&&game.titolo.toLocaleLowerCase().includes(term)).slice(0,selected?49:50);return selected?[selected,...matches]:matches},[catalog,query,selected,selectedUrl]);
 const record=records.find(item=>item.url===selectedUrl);
 const noMatches=!!query.trim()&&!catalog.some(game=>game.titolo.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 useEffect(()=>{heading.current?.focus()},[]);
 return <section className="hub-game-preview" aria-labelledby="hub-game-preview-title">
  <h1 id="hub-game-preview-title" ref={heading} tabIndex={-1}>{t.title}</h1><p className="hub-hint">{t.intro}</p>
  <div className="hub-game-picker"><label>{t.search}<input value={query} onChange={event=>setQuery(event.target.value)}/></label><p className="hub-hint" id="hub-game-picker-help">{t.limit}</p><p role="status" className="hub-hint">{noMatches?t.noMatches:''}</p><label>{t.pick}<select value={selectedUrl} aria-describedby="hub-game-picker-help" onChange={event=>onSelect(event.target.value)}>{options.map(game=><option key={game.url} value={game.url}>{game.titolo}</option>)}</select></label></div>
  {selected&&<><section className="hub-game-summary" aria-labelledby="hub-game-name"><h2 id="hub-game-name"><bdi dir="auto">{selected.titolo}</bdi></h2><h3>{t.own}</h3>{message==='saved'&&<p role="status" className="hub-message">{t.saved}</p>}{record?<><p>{t.status}: {t[record.status]}</p><p>{t.rating}: {record.rating>0?<span aria-label={`${record.rating} / 5`}>{'★'.repeat(record.rating)}{'☆'.repeat(5-record.rating)}</span>:t.unrated}</p>{record.rating>0&&record.opinion&&<p className="hub-bio">{record.opinion}</p>}</>:<p>{t.missing}</p>}<button type="button" className="hub-primary" onClick={()=>onEdit(selected.url)}>{record?t.edit:t.add}</button></section>
  <SampleReportDemo key={selected.url} lang={lang} gameTitle={selected.titolo}/></>}
 </section>;
}
