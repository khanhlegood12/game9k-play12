'use client';
import {useEffect,useId,useRef,useState} from 'react';
import copy from '../../lib/gamehub-delete-preview-copy';

// A local confirmation, not a real review or account deletion.
export default function DeleteSample({title,lang,labels,disabled,onOpen,onDelete}){
 const [open,setOpen]=useState(false),trigger=useRef(null),cancel=useRef(null),id=useId(),text=copy[lang]||copy.en;
 useEffect(()=>{if(open)cancel.current?.focus()},[open]);
 useEffect(()=>{if(disabled)setOpen(false)},[disabled]);
 function close(){setOpen(false);trigger.current?.focus()}
 return <div className="hub-delete-sample">
  <button ref={trigger} type="button" disabled={disabled} aria-label={`${labels.remove}: ${title}`} aria-expanded={open} onClick={()=>{onOpen();setOpen(true)}}>{labels.remove}</button>
  {open&&!disabled&&<div className="hub-delete-confirm" role="group" aria-labelledby={id} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();close()}}}>
   <p id={id}>{text.question} <bdi dir="auto">{title}</bdi></p>
   <div><button ref={cancel} type="button" onClick={close}>{labels.cancel}</button> <button type="button" onClick={onDelete}>{text.confirm}</button></div>
  </div>}
 </div>;
}
