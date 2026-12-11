'use client';
import {createContext,useContext,useLayoutEffect,useRef} from 'react';
import {useLanguage} from './language';
import messages from '../../data/studio-navigation-confirm.json';
import fundingMessages from '../../data/funding-round-navigation.json';
import interestMessages from '../../data/funding-interest-navigation.json';

const Context=createContext(null);
export function StudioNavigationProvider({children}){
 const current=useRef(null);
 return <Context.Provider value={current}>{children}</Context.Provider>;
}
// The callback reads current sibling refs at click time; cleanup cannot erase a
// newer registration if a component is replaced during an account transition.
export function useStudioNavigationRisk(check){
 const current=useContext(Context);
 useLayoutEffect(()=>{
  if(!current)return;
  const entry={check};current.current=entry;
  return()=>{if(current.current===entry)current.current=null};
 },[current,check]);
}
export function useStudioNavigationGuard(){
 const current=useContext(Context),{lang}=useLanguage();
 return (event,href)=>{
  const normalize=path=>path.replace(/\/+$/,'')||'/';
  if(normalize(window.location.pathname)===normalize(href))return;
  const risk=current?.current?.check();
  const copy=risk==='funding-round'?fundingMessages:risk==='funding-interest'?interestMessages:messages;
  if(risk&&!window.confirm(copy[lang]||copy.en))event.preventDefault();
 };
}
