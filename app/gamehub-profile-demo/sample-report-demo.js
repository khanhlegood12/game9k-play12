'use client';
// Fictional, local-only interaction. No report, account or text is sent/stored.
import {useEffect,useId,useRef,useState} from 'react';
import translations from '../../lib/gamehub-preview-translations';

const copy={
 ...translations.report,
 vi:{heading:'Báo cáo đánh giá — ví dụ',intro:'Các đánh giá dưới đây là dữ liệu giả lập, không phải đánh giá thật. Lựa chọn chỉ tồn tại khi xem phần này; không báo cáo cho quản trị viên.',game:'Game minh họa',author1:'Tác giả mẫu A',author2:'Tác giả mẫu B',text1:'Đây là một nhận xét giả lập về game.',text2:'Đây là một nhận xét giả lập khác.',report:'Thử báo cáo',reported:'Đã mô phỏng báo cáo',formTitle:'Chọn lý do báo cáo mẫu',help:'Chỉ chọn một lý do; không nhập thông tin cá nhân. Không có báo cáo thật nào được gửi.',harassment:'Quấy rối',sexual:'Nội dung tình dục',violence:'Bạo lực',spam:'Thư rác',other:'Lý do khác',submit:'Mô phỏng gửi báo cáo',cancel:'Hủy',done:'Đã mô phỏng báo cáo trong bản xem thử. Không có báo cáo thật nào được gửi.'},
 en:{heading:'Report a review — example',intro:'The reviews below are fictional, not real reviews. Choices exist only while viewing this section; nothing is reported to moderators.',game:'Example game',author1:'Sample author A',author2:'Sample author B',text1:'This is a fictional opinion about the game.',text2:'This is another fictional opinion.',report:'Try reporting',reported:'Report simulated',formTitle:'Choose a sample report reason',help:'Choose one reason; do not enter personal information. No real report will be sent.',harassment:'Harassment',sexual:'Sexual content',violence:'Violence',spam:'Spam',other:'Other',submit:'Simulate reporting',cancel:'Cancel',done:'Report simulated in this preview. No real report was sent.'}
};
const reasons=['harassment','sexual','violence','spam','other'];
const samples=[{id:'a',author:'author1',text:'text1',rating:4},{id:'b',author:'author2',text:'text2',rating:3}];
export default function SampleReportDemo({lang,gameTitle}){
 const t=copy[lang]||copy.en,uid=useId();
 const [active,setActive]=useState(null),[reason,setReason]=useState(''),[done,setDone]=useState([]),[message,setMessage]=useState(false);
 const formHeading=useRef(null),notice=useRef(null),buttons=useRef({}),focusBack=useRef(null);
 useEffect(()=>{
  if(active!==null){formHeading.current?.focus();return}
  if(focusBack.current==='notice')notice.current?.focus();
  else if(focusBack.current)buttons.current[focusBack.current]?.focus();
  focusBack.current=null;
 },[active]);
 function start(id){setMessage(false);setReason('');setActive(id)}
 function cancel(){focusBack.current=active;setActive(null);setReason('')}
 function submit(event){event.preventDefault();if(!active||!reasons.includes(reason))return;setDone(previous=>previous.includes(active)?previous:[...previous,active]);focusBack.current='notice';setActive(null);setReason('');setMessage(true)}
 return <section className="hub-report-demo" aria-labelledby={`${uid}-heading`}>
  <h2 id={`${uid}-heading`}>{t.heading}</h2><p className="hub-hint">{t.intro}</p><p className="hub-hint">{t.game}: <strong><bdi dir="auto">{gameTitle}</bdi></strong></p>
  <div ref={notice} tabIndex={-1} role="status" className={message?'hub-message':'hub-report-notice'}>{message?t.done:''}</div>
  <div className="hub-reviews">{samples.map(sample=><article key={sample.id}>
   <h3>{t[sample.author]}</h3><p className="hub-stars" aria-label={`${sample.rating} / 5`}>{'★'.repeat(sample.rating)}{'☆'.repeat(5-sample.rating)}</p><p>{t[sample.text]}</p>
   <button type="button" aria-label={`${done.includes(sample.id)?t.reported:t.report}: ${t[sample.author]}`} ref={node=>{buttons.current[sample.id]=node}} disabled={done.includes(sample.id)} onClick={()=>start(sample.id)}>{done.includes(sample.id)?t.reported:t.report}</button>
   {active===sample.id&&<section className="hub-report-form" aria-labelledby={`${uid}-form-title`}><h4 tabIndex={-1} ref={formHeading} id={`${uid}-form-title`}>{t.formTitle}: {t[sample.author]}</h4><p id={`${uid}-help`} className="hub-hint">{t.help}</p><form onSubmit={submit} aria-describedby={`${uid}-help`}><fieldset><legend>{t.formTitle}</legend>{reasons.map(key=><label key={key}><input type="radio" name={`${uid}-reason`} value={key} checked={reason===key} onChange={()=>setReason(key)}/>{t[key]}</label>)}</fieldset><div className="hub-form-actions"><button type="submit" className="hub-primary" disabled={!reason}>{t.submit}</button><button type="button" onClick={cancel}>{t.cancel}</button></div></form></section>}
  </article>)}</div>
 </section>;
}
