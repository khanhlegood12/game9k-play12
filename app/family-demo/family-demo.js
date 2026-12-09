'use client';
import { useEffect, useReducer, useRef, useState } from 'react';
import SiteHeader from '../components/site-header';
import { useLanguage } from '../components/language';
import translations from '../../data/family-demo-translations.json';
import publicPreviewText from '../../data/family-public-preview-translations.json';
import previewSteps from '../../data/family-preview-steps-translations.json';
import FamilyAccountLink from '../family/family-account-link';
import { familyDemoReducer, initialFamilyDemoState, normalizeSampleNickname } from '../../lib/family-demo-state';
import { getSampleMilestoneProgress } from '../../lib/family-demo-milestones';
import { SAMPLE_GAMES as samples } from '../../lib/family-demo-plays';
import './family-demo.css';

// Examples only. No data is sent, read or retained outside React state.
export default function FamilyDemo({ publicPreview = false }) {
  const { lang } = useLanguage();
  const t = translations[lang];
  const [role, setRole] = useState('player');
  const [gameToPlay, setGameToPlay] = useState(samples[0]);
  const [game, setGame] = useState(samples[0]);
  const [style, setStyle] = useState('direct');
  const [sharingConfirmed, setSharingConfirmed] = useState(false);
  const [sharingPrompt, setSharingPrompt] = useState(null);
  const [unlinkPrompt, setUnlinkPrompt] = useState(null);
  const [removePrompt, setRemovePrompt] = useState(null);
  const [consentPrompt, setConsentPrompt] = useState(null);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [nameEdit, setNameEdit] = useState(null);
  const [nameError, setNameError] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [{ progressEnabled, nicknames, nicknameRevision, consentRevision, basePoints, played, linked, linkRevision, activitySharing, sharingRevision, sharingMessage, invitation, invitationRevision, connectionMessage, suggestionRevision, suggestions, dismissed, parentMessage, playerMessage }, dispatch] = useReducer(familyDemoReducer, publicPreview ? {...initialFamilyDemoState, linked:false, activitySharing:false, suggestions:[]} : initialFamilyDemoState);
  const suggestionsHeading = useRef(null);
  const dismissedHeading = useRef(null);
  const connectionHeading = useRef(null);
  const sharingHeading = useRef(null);
  const sharingPromptHeading = useRef(null);
  const unlinkPromptHeading = useRef(null);
  const parentSuggestionsHeading = useRef(null);
  const removePromptHeading = useRef(null);
  const consentHeading = useRef(null);
  const consentPromptHeading = useRef(null);
  const progressHeading = useRef(null);
  const nicknameHeading = useRef(null);
  const nicknameInput = useRef(null);
  const firstConsentRender = useRef(true);
  useEffect(() => { if (sharingPrompt) sharingPromptHeading.current?.focus(); }, [sharingPrompt]);
  useEffect(() => { if (unlinkPrompt) unlinkPromptHeading.current?.focus(); }, [unlinkPrompt]);
  useEffect(() => { if (removePrompt) removePromptHeading.current?.focus(); }, [removePrompt]);
  useEffect(() => { if (nameEdit) nicknameInput.current?.focus(); }, [!!nameEdit]);
  useEffect(() => { if (consentPrompt) consentPromptHeading.current?.focus(); }, [consentPrompt]);
  useEffect(() => { if (firstConsentRender.current) { firstConsentRender.current = false; return; } (progressEnabled ? consentHeading : progressHeading).current?.focus(); }, [progressEnabled]);
  const changeRole = next => { setRole(next); setSharingConfirmed(false); setSharingPrompt(null); setUnlinkPrompt(null); setRemovePrompt(null); setConsentPrompt(null); setAgeConfirmed(false); setNameEdit(null); setNameError(false); setNameSaved(false); dispatch({type: next === 'player' ? 'clear-player-message' : 'clear-parent-message'}); };
  const connectionAction = type => {
    dispatch({type, role, confirmed: sharingConfirmed, expectedRevision:invitationRevision});
    setSharingConfirmed(false);
    setSharingPrompt(null);
    setUnlinkPrompt(null);
    setRemovePrompt(null);
    connectionHeading.current?.focus();
  };
  const dismiss = gameName => {
    dispatch({ type: 'dismiss', role, game: gameName, expectedRevision:suggestionRevision });
    suggestionsHeading.current?.focus();
  };
  const restore = gameName => {
    dispatch({ type: 'restore', role, game: gameName, expectedRevision:suggestionRevision });
    dismissedHeading.current?.focus();
  };
  const suggest = () => dispatch({ type: 'suggest', role, game, style, expectedRevision:suggestionRevision });
  const confirmRemove = () => {
    if (!removePrompt || role !== 'parent') return;
    dispatch({ type:'remove-suggestion', role, confirmed:true, game:removePrompt.game, expectedRevision:removePrompt.revision });
    setRemovePrompt(null);
    parentSuggestionsHeading.current?.focus();
  };
  const cancelRemove = () => { setRemovePrompt(null); parentSuggestionsHeading.current?.focus(); };
  const confirmSharing = () => {
    if (!sharingPrompt) return;
    dispatch({type:'set-sharing', role, confirmed:true, enabled:sharingPrompt.enabled, expectedRevision:sharingPrompt.revision});
    setSharingPrompt(null);
    sharingHeading.current?.focus();
  };
  const cancelSharing = () => { setSharingPrompt(null); sharingHeading.current?.focus(); };
  const confirmUnlink = () => {
    if (!unlinkPrompt || unlinkPrompt.role !== role) return;
    dispatch({type:'unlink', role, confirmed:true, expectedRevision:unlinkPrompt.revision});
    setUnlinkPrompt(null);
    setRemovePrompt(null);
    connectionHeading.current?.focus();
  };
  const cancelUnlink = () => { setUnlinkPrompt(null); connectionHeading.current?.focus(); };
  const confirmDisable = () => {
    if (!consentPrompt || role !== 'player') return;
    dispatch({type:'disable-progress',role,confirmed:true,expectedRevision:consentPrompt.revision});
    setConsentPrompt(null); setSharingConfirmed(false); setSharingPrompt(null); setUnlinkPrompt(null); setRemovePrompt(null); setAgeConfirmed(false); setGameToPlay(samples[0]); setGame(samples[0]); setStyle('direct'); setNameEdit(null); setNameError(false); setNameSaved(false);
  };
  const saveName = () => {
    if (!nameEdit || nameEdit.role !== role) return;
    const name=normalizeSampleNickname(nameEdit.value);
    if (name === null) { setNameError(true); nicknameInput.current?.focus(); return; }
    dispatch({type:'rename',role,name,confirmed:true,expectedRevision:nameEdit.revision});
    setNameEdit(null); setNameError(false); setNameSaved(true); nicknameHeading.current?.focus();
  };
  const count = basePoints + played.length;
  const hasPlayed = played.includes(gameToPlay);
  const milestone = getSampleMilestoneProgress(count);
  const formatPoints = value => new Intl.NumberFormat(lang).format(value);
  return <main className="family-demo">
    <SiteHeader />
    <div className="family-demo-banner" role="note"><strong>{t[0]}</strong><p>{t[1]}</p>{publicPreview && <p>{publicPreviewText[lang].note}</p>}</div>
    {publicPreview && <FamilyAccountLink />}
    <header className="family-demo-heading"><div><p className="family-demo-kicker">GAME9K</p><h1>{t[2]}</h1><p>{t[3]}</p></div><div className="family-demo-role" role="group" aria-label={`${t[4]} / ${t[5]}`}><button type="button" aria-pressed={role === 'player'} onClick={() => changeRole('player')}>{t[4]}</button><button type="button" aria-pressed={role === 'parent'} onClick={() => changeRole('parent')}>{t[5]}</button></div></header>
    {publicPreview && <section className="family-demo-card family-demo-guide" aria-labelledby="family-preview-guide"><h2 id="family-preview-guide">{previewSteps[lang].title}</h2><ol><li>{previewSteps[lang].invite}</li><li>{previewSteps[lang].suggest}</li><li>{previewSteps[lang].progress}</li></ol>{progressEnabled && <a href="#family-preview-connection">{previewSteps[lang].go}</a>}</section>}
    {!progressEnabled ? <section className="family-demo-card family-demo-invite"><h2 ref={progressHeading} tabIndex={-1}>{t[102]}</h2><p>{t[103]}</p>{role === 'player' && <><label><input type="checkbox" checked={ageConfirmed} onChange={e=>setAgeConfirmed(e.target.checked)} /><span>{t[104]}</span></label><button type="button" className="family-demo-action" disabled={!ageConfirmed} onClick={() => {dispatch({type:'enable-progress',role,confirmed:true,ageConfirmed,expectedRevision:consentRevision});setAgeConfirmed(false);}}>{t[105]}</button></>}</section> : <div className="family-demo-layout">
      <div className="family-demo-primary">
        {role === 'player' ? <>
          <section className="family-demo-card family-demo-score"><div className="family-demo-score-head"><div><p className="family-demo-eyebrow">{t[6]}</p><strong><bdi>{formatPoints(count)}</bdi></strong></div><div className="family-demo-today"><span>{t[7]}</span><b>{played.length} / 10</b></div></div><progress max="10" value={played.length} aria-label={t[7]} /><p>{t[8]}</p><p>{basePoints === 3 ? t[90] : t[106]}</p><div className="family-demo-play-form"><label>{t[89]}<select value={gameToPlay} onChange={e => setGameToPlay(e.target.value)}>{samples.map(g => <option key={g} value={g}>{g}</option>)}</select></label><button className="family-demo-action" type="button" onClick={() => dispatch({type:'play',role,game:gameToPlay,expectedRevision:consentRevision})} disabled={hasPlayed}>{hasPlayed ? t[10] : t[9]}</button></div><p className="family-demo-detail"><strong>{t[26]}</strong> · {t[27]}</p><div className="family-demo-divider" /><h2 className="family-demo-milestone-heading">{t[72]}</h2><p>{t[77]}</p>{milestone.next !== null ? <><p>{t[73]}: <bdi>{formatPoints(milestone.next)}</bdi> {t[74]}</p><progress max={milestone.next} value={count} aria-label={t[78]} aria-valuetext={`${formatPoints(count)} / ${formatPoints(milestone.next)} ${t[74]}`} /></> : <p>{t[76]}</p>}<p className="family-demo-feedback" role="status" aria-live="polite">{played.length > 0 && milestone.achieved !== null ? <>{t[75]}: <bdi>{formatPoints(milestone.achieved)}</bdi> {t[74]}</> : ''}</p></section>
          <section className="family-demo-card"><p className="family-demo-eyebrow">{t[11]}</p><h2 ref={suggestionsHeading} tabIndex={-1}>{t[31]}</h2>
            <p>{t[12]}</p>
            {linked && suggestions.length ? <ul className="family-demo-list">{suggestions.map(item => <li className="family-demo-game" key={item.game}><span className="family-demo-game-art" aria-hidden="true">✦</span><div className="family-demo-game-info"><strong dir="auto">{item.game}</strong><p>{t[11]} · {item.style === 'direct' ? t[20] : t[21]}</p><p>{item.style === 'direct' ? t[85] : t[86]}</p></div><button type="button" className="family-demo-secondary" aria-label={`${t[32]}: ${item.game}`} onClick={() => dismiss(item.game)}>{t[32]}</button></li>)}</ul> : <p>{linked ? t[33] : t[55]}</p>}
            <div className="family-demo-divider" /><h3 ref={dismissedHeading} tabIndex={-1}>{t[34]}</h3><p>{t[35]}</p>
            {dismissed.length > 0 && <ul className="family-demo-list">{dismissed.map(name => <li className="family-demo-game" key={name}><strong className="family-demo-game-info" dir="auto">{name}</strong><button type="button" className="family-demo-secondary" aria-label={`${t[36]}: ${name}`} onClick={() => restore(name)}>{t[36]}</button></li>)}</ul>}
            <p className="family-demo-feedback" role="status" aria-live="polite">{playerMessage !== null ? t[playerMessage] : ''}</p>
          </section>
        </> : <>
          {linked ? <><section className="family-demo-card"><p className="family-demo-eyebrow">{t[15]}</p><h2>{t[29]}</h2>{activitySharing ? <>{played.length ? <ul className="family-demo-list">{played.map(name => <li className="family-demo-activity" key={name}><span className="family-demo-game-art" aria-hidden="true">▶</span><div><strong dir="auto">{name}</strong><p>{t[16]} · {t[7]}</p></div></li>)}</ul> : <p>{t[88]}</p>}<p>{t[17]}</p><p>{basePoints === 3 ? t[90] : t[106]}</p></> : <p role="status">{t[70]}</p>}</section>
          {activitySharing && <section className="family-demo-card family-demo-shared-score"><h2>{t[84]}</h2><p className="family-demo-shared-total"><strong><bdi>{formatPoints(count)}</bdi></strong> {t[74]}</p><p>{t[77]}</p>{milestone.next !== null ? <><p>{t[73]}: <bdi>{formatPoints(milestone.next)}</bdi> {t[74]}</p><progress max={milestone.next} value={count} aria-label={t[78]} aria-valuetext={`${formatPoints(count)} / ${formatPoints(milestone.next)} ${t[74]}`} /></> : <p>{t[76]}</p>}</section>}
          <section className="family-demo-card"><p className="family-demo-eyebrow">{t[11]}</p><h2>{t[18]}</h2><div className="family-demo-form"><label>{t[31]}<select value={game} onChange={e => {setGame(e.target.value); dispatch({type: 'clear-parent-message'});}}>{samples.map(g=><option key={g} value={g}>{g}</option>)}</select></label><fieldset><legend>{t[19]}</legend><label><input type="radio" name="style" value="direct" checked={style === 'direct'} onChange={e=>{setStyle(e.target.value);dispatch({type: 'clear-parent-message'});}} /> {t[20]}</label><label><input type="radio" name="style" value="gentle" checked={style === 'gentle'} onChange={e=>{setStyle(e.target.value);dispatch({type: 'clear-parent-message'});}} /> {t[21]}</label></fieldset><p>{t[22]}</p><div className="family-demo-suggestion-preview"><strong>{t[87]}</strong><p><bdi>{game}</bdi></p><p>{style === 'direct' ? t[85] : t[86]}</p></div><button type="button" className="family-demo-action" onClick={suggest}>{t[23]}</button></div><div className="family-demo-divider" /><h3 ref={parentSuggestionsHeading} tabIndex={-1}>{t[91]}</h3><p>{t[94]}</p>{suggestions.length ? <ul className="family-demo-list">{suggestions.map(item => <li className="family-demo-game" key={item.game}><div className="family-demo-game-info"><strong dir="auto">{item.game}</strong><p>{item.style === 'direct' ? t[20] : t[21]}</p></div><button type="button" className="family-demo-secondary" aria-label={`${t[92]}: ${item.game}`} onClick={() => {setSharingPrompt(null); setUnlinkPrompt(null); setConsentPrompt(null); setNameEdit(null); setNameError(false); setRemovePrompt({game:item.game,revision:suggestionRevision});}}>{t[92]}</button></li>)}</ul> : <p>{t[33]}</p>}{removePrompt && <div className="family-demo-remove-confirm"><h4 ref={removePromptHeading} tabIndex={-1}>{t[93]}</h4><p><bdi>{removePrompt.game}</bdi></p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={confirmRemove}>{t[67]}</button><button type="button" className="family-demo-secondary" onClick={cancelRemove}>{t[68]}</button></div></div>}<p className="family-demo-feedback" role="status" aria-live="polite">{parentMessage !== null ? t[parentMessage] : ''}</p></section></> : <section className="family-demo-card"><p>{t[59]}</p><p>{t[55]}</p></section>}
        </>}
      </div>
      <aside className="family-demo-side"><section className="family-demo-card family-demo-invite"><h2 ref={nicknameHeading} tabIndex={-1}>{t[107]}</h2><p>{t[108]}</p><p><bdi>{nicknames[role]}</bdi></p>{nameEdit ? <><label className="family-demo-name-label"><span>{t[110]}</span><input ref={nicknameInput} type="text" autoComplete="off" maxLength={80} value={nameEdit.value} aria-invalid={nameError} aria-describedby={nameError ? 'sample-nickname-error' : undefined} onChange={e=>{setNameEdit({...nameEdit,value:e.target.value});setNameError(false);}} /></label>{nameError && <p id="sample-nickname-error" role="alert">{t[112]}</p>}<div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={saveName}>{t[111]}</button><button type="button" className="family-demo-secondary" onClick={() => {setNameEdit(null);setNameError(false);nicknameHeading.current?.focus();}}>{t[68]}</button></div></> : <button type="button" className="family-demo-secondary" onClick={() => {setSharingPrompt(null);setUnlinkPrompt(null);setRemovePrompt(null);setConsentPrompt(null);setNameSaved(false);setNameEdit({role,revision:nicknameRevision,value:nicknames[role]});}}>{t[109]}</button>}<p className="family-demo-feedback" role="status" aria-live="polite">{nameSaved ? t[113] : ''}</p></section>{role === 'player' && <section className="family-demo-card"><h2 ref={consentHeading} tabIndex={-1}>{t[97]}</h2><p>{t[98]}</p>{consentPrompt ? <div className="family-demo-unlink-confirm"><h3 ref={consentPromptHeading} tabIndex={-1}>{t[100]}</h3><p>{t[101]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={confirmDisable}>{t[99]}</button><button type="button" className="family-demo-secondary" onClick={() => {setConsentPrompt(null);consentHeading.current?.focus();}}>{t[68]}</button></div></div> : <button type="button" className="family-demo-secondary" onClick={() => {setSharingPrompt(null);setUnlinkPrompt(null);setRemovePrompt(null);setNameEdit(null);setNameError(false);setConsentPrompt({revision:consentRevision});}}>{t[99]}</button>}</section>}{linked && <section className="family-demo-card family-demo-sharing"><h2 ref={sharingHeading} tabIndex={-1}>{t[60]}</h2><p><strong>{activitySharing ? t[61] : t[62]}</strong></p><p>{t[69]}</p>{role === 'player' && <><p>{t[71]}</p>{sharingPrompt ? <div className="family-demo-sharing-confirm"><p ref={sharingPromptHeading} tabIndex={-1}>{sharingPrompt.enabled ? t[66] : t[65]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={confirmSharing}>{t[67]}</button><button type="button" className="family-demo-secondary" onClick={cancelSharing}>{t[68]}</button></div></div> : <button type="button" className="family-demo-secondary" onClick={() => {setUnlinkPrompt(null); setConsentPrompt(null); setNameEdit(null); setNameError(false); setSharingPrompt({enabled:!activitySharing,revision:sharingRevision});}}>{activitySharing ? t[63] : t[64]}</button>}<p className="family-demo-feedback" role="status" aria-live="polite">{sharingMessage !== null ? t[sharingMessage] : ''}</p></>}</section>}<section id="family-preview-connection" className="family-demo-card family-demo-connection"><p className="family-demo-eyebrow">{t[13]}</p><h2 ref={connectionHeading} tabIndex={-1}>{linked ? t[30] : t[41]}</h2><p>{t[14]}</p>
        {linked ? unlinkPrompt ? <div className="family-demo-unlink-confirm"><h3 ref={unlinkPromptHeading} tabIndex={-1}>{t[79]}</h3><p>{t[80]}</p><p>{t[81]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" onClick={confirmUnlink}>{t[82]}</button><button type="button" className="family-demo-secondary" onClick={cancelUnlink}>{t[83]}</button></div></div> : <button type="button" className="family-demo-secondary" onClick={() => {setSharingPrompt(null); setRemovePrompt(null); setConsentPrompt(null); setNameEdit(null); setNameError(false); setUnlinkPrompt({role,revision:linkRevision});}}>{t[42]}</button> : !invitation ? <div className="family-demo-invite"><label><input type="checkbox" checked={sharingConfirmed} onChange={e=>setSharingConfirmed(e.target.checked)} /> <span>{t[44]}</span></label><button type="button" className="family-demo-action" disabled={!sharingConfirmed} onClick={() => connectionAction('invite')}>{t[43]}</button></div> : <div className="family-demo-invite"><p><strong>{t[46]}: </strong><bdi>{nicknames[invitation.creator]}</bdi> · {invitation.creator === 'player' ? t[4] : t[5]}</p><p>{t[47]}</p><p>{t[48]}</p>{invitation.creator === role ? <><p>{t[45]}</p><div className="family-demo-invite-buttons"><button type="button" className="family-demo-secondary" onClick={() => connectionAction('cancel-invite')}>{t[52]}</button><button type="button" className="family-demo-secondary" onClick={() => connectionAction('expire-invite')}>{t[53]}</button></div></> : <><label><input type="checkbox" checked={sharingConfirmed} onChange={e=>setSharingConfirmed(e.target.checked)} /> <span>{t[49]}</span></label><div className="family-demo-invite-buttons"><button type="button" className="family-demo-action" disabled={!sharingConfirmed} onClick={() => connectionAction('accept-invite')}>{t[50]}</button><button type="button" className="family-demo-secondary" onClick={() => connectionAction('decline-invite')}>{t[51]}</button></div></>}</div>}
        <p className="family-demo-feedback" role="status" aria-live="polite">{connectionMessage !== null ? t[connectionMessage] : ''}</p><div className="family-demo-divider" /><strong>{t[24]}</strong><p>{t[25]}</p></section></aside>
    </div>}
  </main>;
}
