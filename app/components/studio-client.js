'use client';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { supabase as client } from './supabase-client';
import FundingProposals from './funding-proposals';
import {useStudioNavigationRisk} from './studio-navigation-guard';
import StudioProfiles from './studio-profiles';
import AccountProfileSummary from './account-profile-summary';
import { accountDisplayEmail } from '../../lib/account-profile-display';
import accountProfileText from '../../data/account-profile-summary.json';
import signOutUncertain from '../../data/account-signout-uncertain.json';
import signOutPending from '../../data/account-signout-pending.json';
import profileSignOutConfirm from '../../data/studio-profile-signout-confirm.json';
import gameSignOutConfirm from '../../data/studio-game-signout-confirm.json';
import submissionPending from '../../data/studio-submission-pending.json';
import fundingRoundPending from '../../data/funding-round-pending.json';
import fundingRoundCreateRefresh from '../../data/funding-round-create-refresh.json';
import { createFundingRoundCreateFence } from '../../lib/funding-round-create-fence';
import fundingRoundSignOut from '../../data/funding-round-signout.json';
import fundingInterestSignOut from '../../data/funding-interest-signout.json';
import fundingInterestPending from '../../data/funding-interest-pending.json';
import fundingInterestConfirmed from '../../data/funding-interest-confirmed.json';
import fundingInterestAbsent from '../../data/funding-interest-absent.json';
import fundingInterestPreviouslyFound from '../../data/funding-interest-previously-found.json';
import fundingInterestRecovery from '../../data/funding-interest-recovery.json';
import fundingInterestDiscard from '../../data/funding-interest-discard.json';
import fundingInterestDiscarded from '../../data/funding-interest-discarded.json';
import { hasInterestDraft, interestDraftIds } from '../../lib/funding-interest-draft';
import StudioGameChecklist from './studio-game-checklist';
import StudioCategorySearch from './studio-category-search';
import { beginGoogleSignIn } from '../../lib/google-auth';
import { observeStudioSession } from '../../lib/studio-auth-observer';
import { createStudioActionFence } from '../../lib/studio-action-fence';
import { createStudioSubmissionFence } from '../../lib/studio-submission-fence';
import { createAdminUncertaintyFence } from '../../lib/admin-uncertainty-fence';
import { createStudioAdminSnapshot } from '../../lib/studio-admin-snapshot';
import { createStudioLoadScope } from '../../lib/studio-load-scope';
import { isExpectedVoidWrite } from '../../lib/studio-void-write-result';
import { isExpectedMinimalInsert } from '../../lib/studio-insert-result';
import { classifyInterestCheck } from '../../lib/funding-interest-check-result';
import { createInterestCheckFence } from '../../lib/funding-interest-check-fence';
import { createFundingRoundSnapshot } from '../../lib/funding-round-snapshot';
import { createStudioProposalContext } from '../../lib/studio-proposal-context';
import { validateFundingRounds, validateFundingRegistrations } from '../../lib/funding-list-integrity';
import {validateSubmissions,validateAdminSubmissions,validateSubmissionEvents,validatePublicationObservations} from '../../lib/submission-list-integrity';
import { createStudioActionGate } from '../../lib/studio-action-gate';
import { createStudioItemActionGate } from '../../lib/studio-item-action-gate';
import { validManagePRResponse, isCanonicalPRUrl } from '../../lib/studio-pr-response';
import { reviewedHead, retainReviewedHeads } from '../../lib/studio-pr-head';
import { isStudioInputUrl } from '../../lib/submission-url';
import { formatFundingRegistrationDate } from '../../lib/funding-registration-date';
import fundingRegistrationDate from '../../data/funding-registration-date-translations.json';
import fundingRegistrationFilter from '../../data/funding-registration-filter-translations.json';
import fundingRegistrationRefresh from '../../data/funding-registration-refresh-translations.json';
import fundingRegistrationSearch from '../../data/funding-registration-search-translations.json';
import fundingRoundRefresh from '../../data/funding-round-refresh-translations.json';
import fundingRoundSearch from '../../data/funding-round-search-translations.json';
import studioUrlError from '../../data/studio-url-error-translations.json';
import studioUrlHint from '../../data/studio-url-hint.json';
import studioDescriptionLimitation from '../../data/studio-description-limitation.json';
import ownedStudioText from '../../data/studio-submission-owned-profile.json';
import studioTextError from '../../data/studio-text-error-translations.json';
import invalidLinkTranslations from '../../data/studio-invalid-link-translations.json';
import loadTimeout from '../../data/list-timeout-translations.json';
import loadRetry from '../../data/list-retry-translations.json';
import groups from '../../data/categories.json';
import catalogTranslations from '../../data/translations.json';
import { PAGE_SIZE, pageSlice, prLabel, fetchAllPages } from '../../lib/studio-pagination';
import { adminNoticeTone, fundingNoticeTone, authNoticeTone, studioNoticeTone } from '../../lib/notice-tone';
import './studio.css';
import { useLanguage } from './language';
import accountTranslations from '../../data/account-translations.json';
import sessionLoading from '../../data/session-loading-translations.json';
import sessionErrorText from '../../data/session-error-translations.json';
import listLoading from '../../data/list-loading-translations.json';
import studioTranslations from '../../data/studio-translations.json';
import studioStatusTranslations from '../../data/studio-status-translations.json';
import submissionFilter from '../../data/studio-submission-filter-translations.json';
import submissionProfileTranslations from '../../data/studio-submission-profile-translations.json';
import studioFormGroups from '../../data/studio-form-groups.json';
import formGuidance from '../../data/studio-form-guidance.json';
import characterCountTranslations from '../../data/character-count-translations.json';
import fundingTranslations from '../../data/funding-translations.json';
import fundingFormGroups from '../../data/funding-form-groups.json';
import adminTranslations from '../../data/admin-translations.json';
import adminSubmissionSearch from '../../data/admin-submission-search-translations.json';
import adminMessages from '../../data/admin-messages.json';
import adminUncertain from '../../data/admin-uncertain-translations.json';
import adminPrUncertainTarget from '../../data/admin-pr-uncertain-target.json';
import adminUncertainSummary from '../../data/admin-uncertain-summary-translations.json';
import actionOutdated from '../../data/studio-action-outdated-translations.json';
import rejectionUncertain from '../../data/admin-rejection-uncertain-translations.json';
import rejectionUnlock from '../../data/admin-rejection-unlock-translations.json';
import adminAccessTranslations from '../../data/admin-access-translations.json';
import historyTranslations from '../../data/submission-history-translations.json';
import publicationTranslations from '../../data/publication-translations.json';
import submitUncertain from '../../data/studio-submit-uncertain-translations.json';
import submitUnlock from '../../data/studio-submit-unlock-translations.json';
import fundingUncertain from '../../data/funding-uncertain-translations.json';
import fundingClose from '../../data/funding-close-translations.json';
import fundingCloseConfirmedRefresh from '../../data/funding-close-confirmed-refresh.json';
import fundingCloseUncertain from '../../data/funding-close-uncertain-translations.json';
import fundingSelfCheck from '../../data/funding-self-check-translations.json';
import observationErrorTranslations from '../../data/publication-observation-error-translations.json';
import publicationUncertain from '../../data/publication-uncertain-translations.json';
import reconcileUncertain from '../../data/reconcile-uncertain-translations.json';
import reconcileExpected from '../../data/reconcile-expected-translations.json';
import submissionStale from '../../data/studio-submission-stale-translations.json';
import adminSubmissionStale from '../../data/admin-submission-stale-translations.json';
import reconcileTranslations from '../../data/reconcile-translations.json';
import reconcileRefreshNotice from '../../data/reconcile-refresh-translations.json';
import {hasMatchingSubmission,retainUnconfirmed,recordUnconfirmed} from '../../lib/studio-reconcile-refresh';

// An HTTPS address is not a safety or ownership guarantee. Hide malformed
// saved addresses (including credentials) rather than rendering an unsafe href.
function SubmissionLink({url,label,title,lang}) {
  const context=<span className="sr-only"> — <bdi>{title}</bdi></span>;
  return isStudioInputUrl(url) ? <a href={url} target="_blank" rel="noreferrer">{label}{context}</a> : <span>{label}: {invalidLinkTranslations[lang]}{context}</span>;
}
function AdminPRLink({url,label,lang}) {
  return isCanonicalPRUrl(url) ? <a href={url} target="_blank" rel="noreferrer">{label}</a> : <span>{invalidLinkTranslations[lang]}</span>;
}

function ListLoading({ lang }) {
  return <p className="studio-list-loading" role="status"><span aria-hidden="true" />{listLoading[lang]}</p>;
}

function RequiredMark() {
  return <span className="required-mark" aria-hidden="true"> *</span>;
}

// maxLength follows the browser's UTF-16 counting, so the hint matches validation.
function LimitedTextarea({ label, lang, value, maxLength, ...props }) {
  const hintId = useId();
  const count = characterCountTranslations[lang]
    .replace('{used}', new Intl.NumberFormat(lang).format(value.length))
    .replace('{max}', new Intl.NumberFormat(lang).format(maxLength));
  return <><textarea {...props} aria-label={label} aria-describedby={[hintId,props['aria-describedby']].filter(Boolean).join(' ')} value={value} maxLength={maxLength} /><small className="field-counter" id={hintId} dir="auto">{count}</small></>;
}

function SubmissionProfileLink({ item, lang }) {
  // A missing field is not evidence of an unlinked row (old mocks/schema).
  if (item.studio_profile_id === undefined) return null;
  return <p className="studio-profile-link-status">{submissionProfileTranslations[lang][item.studio_profile_id ? 0 : 1]}</p>;
}

function StatusLabel({ status, children }) {
  return <span className="status-label" data-status={status}>{children}</span>;
}

function PaginatedList({ items, empty, label, children, studioText, paginationLabel, jump, onJumpDone }) {
  const [page, setPage] = useState(1);
  const result = pageSlice(items, page);
  useEffect(()=>{if(jump)setPage(jump.page)},[jump]);
  useEffect(()=>{
    if(!jump || result.current!==jump.page)return;
    const target=jump.kind==='studio' ? [...document.querySelectorAll('article[data-studio-submission]')].find(node=>node.dataset.studioSubmission===jump.id) : [...document.querySelectorAll('article[data-admin-submission]')].find(node=>node.dataset.adminSubmission===jump.id);
    if(target){target.focus();onJumpDone?.()}
  },[jump,result.current,onJumpDone]);
  if (!items.length) return <p className="studio-empty">{empty}</p>;
  return <>{result.items.map(children)}{result.pages > 1 && <nav className="studio-pagination" aria-label={paginationLabel || (studioText ? studioText[30] : `Phân trang ${label}`)}><button type="button" disabled={result.current === 1} onClick={() => setPage(result.current - 1)}>{studioText ? studioText[26] : "Trước"}</button><span aria-live="polite">{studioText ? studioText[28] : "Trang"} {result.current} / {result.pages} · {items.length} {studioText ? studioText[29] : "mục"}</span><button type="button" disabled={result.current === result.pages} onClick={() => setPage(result.current + 1)}>{studioText ? studioText[27] : "Sau"}</button></nav>}</>;
}

export default function StudioClient({ mode }) {
  const studioFormRef = useRef(null), studioValidationId = useId(), studioUrlHintId = useId(), studioDescriptionHintId = useId();
  const { lang } = useLanguage();
  const accountText = accountTranslations[lang];
  const st = studioTranslations[lang];
  const formGroups = studioFormGroups[lang];
  const ft = fundingTranslations[lang];
  const at = adminTranslations[lang];
  const am = adminMessages[lang];
  const [adminMessage, setAdminMessage] = useState(null);
  // Per-item uncertainty survives other review actions until checked/unlocked.
  const [uncertainRejections,setUncertainRejections]=useState({});
  const [uncertainPrCreates,setUncertainPrCreates]=useState({});
  const rejectionFence=useRef(null), prCreateFence=useRef(null), prManageFence=useRef(null), adminSnapshot=useRef(null);
  if (!adminSnapshot.current) adminSnapshot.current=createStudioAdminSnapshot();
  if (!rejectionFence.current) rejectionFence.current=createAdminUncertaintyFence();
  if (!prCreateFence.current) prCreateFence.current=createAdminUncertaintyFence();
  if (!prManageFence.current) prManageFence.current=createAdminUncertaintyFence();
  const [uncertainPrActions,setUncertainPrActions]=useState({});
  const [adminLoadError, setAdminLoadError] = useState(null);
  const [adminAccess, setAdminAccess] = useState('checking');
  const [adminAccessTimeout, setAdminAccessTimeout] = useState(false);
  const statusText = mode === 'studio' ? studioStatusTranslations[lang] : st.slice(20, 26);
  const statusLabels = Object.fromEntries(['pending', 'rejected', 'pr_creating', 'pr_open', 'pr_closed', 'pr_merged'].map((status, index) => [status, statusText[index]]));
  const [fundingRoundMessage, setFundingRoundMessage] = useState(null);
  const [roundUncertain,setRoundUncertain] = useState(false), [roundChecked,setRoundChecked] = useState(false);
  const roundUncertainRef = useRef(false);
  const roundCreateFence=useRef(null);if(!roundCreateFence.current)roundCreateFence.current=createFundingRoundCreateFence();
  const [roundCreateWarnings,setRoundCreateWarnings]=useState([]);
  const [fundingInterestMessages, setFundingInterestMessages] = useState({});
  const [discardedInterestId, setDiscardedInterestId] = useState(null);
  const fundingRoundsHeadingRef = useRef(null);
  const [fundingCloseMessages, setFundingCloseMessages] = useState({});
  const closeFences = useRef(new Map()), [closeWarnings,setCloseWarnings] = useState([]);
  function updateCloseFences(update) { const next=update(new Map(closeFences.current)); closeFences.current=next; setCloseWarnings([...next.values()]); }
  const [interestChecks, setInterestChecks] = useState({});
  const [fundingRoundError, setFundingRoundError] = useState(null), [fundingRegistrationError, setFundingRegistrationError] = useState(null);
  const categoryLabel = key => { const group = groups.find(g => g.keys.includes(key)); return group ? catalogTranslations[lang][13][group.index] : key; };
  const [studioMessage, setStudioMessage] = useState(null);
  const submissionFence=useRef(null);
  if (!submissionFence.current) submissionFence.current=createStudioSubmissionFence();
  useEffect(()=>{if(studioMessage?.invalidField) studioFormRef.current?.elements.namedItem(studioMessage.invalidField)?.focus()},[studioMessage]);
  const [studioLoadError, setStudioLoadError] = useState(null);
  const [history, setHistory] = useState([]), [historyError, setHistoryError] = useState(null);
  const [publication, setPublication] = useState({});
  const [observationError, setObservationError] = useState(null);
  const [reconciliations, setReconciliations] = useState({}), [reconcileRefreshWarnings, setReconcileRefreshWarnings] = useState([]);
  const [itemActionsBusy, setItemActionsBusy] = useState({});
  const [itemActionOutdated, setItemActionOutdated] = useState({});
  const [authMessage, setAuthMessage] = useState(null);
  const [sessionReady, setSessionReady] = useState(false), [sessionError, setSessionError] = useState(false);
  const [sessionEpoch,setSessionEpoch] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);
  const loadGeneration = useRef(0);
  const sessionEventRevision = useRef(0), retainedAdminProfile = useRef(false);
  const sessionUserId = useRef(null), profileSignOutWarning = useRef(null), proposalDraftWarning = useRef(null);
  const actionFence = useRef(null);
  const actionGate = useRef(null);
  const itemActionGate = useRef(null);
  const loadScope = useRef(null);
  const submissionWriteScope = useRef(null);
  const rejectionWriteScope = useRef(null);
  const prWriteScope = useRef(null);
  const proposalContext = useRef(null);
  if (!proposalContext.current) proposalContext.current = createStudioProposalContext();
  const roundSnapshot = useRef(null);
  if (!roundSnapshot.current) roundSnapshot.current = createFundingRoundSnapshot();
  const roundCheckedRef = useRef(false);
  const interestCheckScopes = useRef(new Map());
  const interestCheckFence = useRef(null);
  if (!interestCheckFence.current) interestCheckFence.current = createInterestCheckFence();
  const publicationScopes = useRef(new Map());
  const reconcileScopes = useRef(new Map());
  const reconcileFences = useRef(new Map()), [reconcileWarnings,setReconcileWarnings] = useState([]);
  function updateReconcileFences(update) { const next=update(new Map(reconcileFences.current)); reconcileFences.current=next; setReconcileWarnings([...next.values()]); }
  const publicationFences = useRef(new Map()), [publicationWarnings,setPublicationWarnings] = useState([]);
  function updatePublicationFences(update) { const next=update(new Map(publicationFences.current)); publicationFences.current=next; setPublicationWarnings([...next.values()]); }
  const uncertainInterestIds = useRef(new Set());
  const observedInterestIds = useRef(new Set());
  const interestWriteScope = useRef(null);
  const roundWriteScope = useRef(null);
  const roundCloseScope = useRef(null);
  function cancelReconcileChecks() { for (const scope of reconcileScopes.current.values()) scope.cancel(); reconcileScopes.current.clear(); }
  function cancelPublicationChecks() { for (const scope of publicationScopes.current.values()) scope.cancel(); publicationScopes.current.clear(); }
  function cancelInterestChecks() { for (const scope of interestCheckScopes.current.values()) scope.cancel(); interestCheckScopes.current.clear(); interestCheckFence.current.reset(); }
  const loadDetail = value => value === '__timeout__' ? loadTimeout[lang] : value === '__not_refreshed__' ? '' : value;
  const [user, setUser] = useState(null), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [ownedStudio,setOwnedStudio]=useState(null),ownedStudioRef=useRef(null);
  const updateOwnedStudio=useCallback(value=>{ownedStudioRef.current=value;setOwnedStudio(value)},[]);
  // Bind event handlers to the identity revision that produced this render.
  // Capturing afresh inside a handler would accept stale A handlers after an
  // A → B → A transition that React has not rendered yet.
  const renderSessionGuard = actionFence.current?.capture(user?.id || null);
  const proposalSessionGuard = user && renderSessionGuard;
  const ownedInfo=ownedStudio?.userId===user?.id&&ownedStudio?.sessionRevision===sessionEventRevision.current?ownedStudio:null;
  const ownedProfile=ownedInfo?.profile||null, canSubmitForStudio=!!ownedProfile&&ownedProfile.status!=='suspended'&&!!renderSessionGuard?.();
  const studioProfileCopy=ownedStudioText[lang]||ownedStudioText.en;
  const [message, setMessage] = useState(''), [items, setItems] = useState([]), [isAdmin, setIsAdmin] = useState(false);
  const [submitChecked, setSubmitChecked] = useState(false);
  const [form, setForm] = useState({studio_name:'', titolo:'', url:'', img:'', desc:'', categoria:'puzzle'});
  // Release only after the success notice and cleared form are both committed.
  useLayoutEffect(()=>{if(studioMessage?.success && !form.studio_name && !form.titolo && !form.url && !form.img && !form.desc && form.categoria==='puzzle')submissionFence.current.renderedSuccess()},[studioMessage,form]);
  const gameDraftChanged=!!(form.studio_name||form.titolo||form.url||form.img||form.desc||form.categoria!=='puzzle');
  const gameDraftAtRisk=mode==='studio' && !!user && (gameDraftChanged||!!studioMessage?.uncertain);
  const [round, setRound] = useState({studio_name:'', game_title:'', version:'', description:'', status:'draft'});
  const [reasons, setReasons] = useState({}), [interest, setInterest] = useState({}), [contacts, setContacts] = useState({}), [registrations, setRegistrations] = useState([]), [approvalNotes, setApprovalNotes] = useState({});
  const [busy, setBusy] = useState(false), [prHeads, setPrHeads] = useState({});
  const prHeadsRef=useRef({});
  function updatePrHeads(update) { const next=typeof update==='function' ? update(prHeadsRef.current) : update; prHeadsRef.current=next; setPrHeads(next); }
  const [confirmedInterest,setConfirmedInterest] = useState({});
  const confirmedInterestIds = useRef(new Set());
  const fundingRoundAtRisk=mode==='funding' && !!user && !!(round.studio_name||round.game_title||round.version||round.description||round.status!=='draft'||roundUncertain||fundingRoundMessage?.pending);
  const fundingInterestAtRisk=mode==='funding' && !!user && (hasInterestDraft(contacts,interest,confirmedInterest)||Object.values(fundingInterestMessages).some(notice=>notice.uncertain||notice.pending));
  const recoverableInterestIds = mode==='funding' && user ? interestDraftIds(contacts,interest,confirmedInterest) : [];
  useStudioNavigationRisk(()=>{
    if(fundingRoundAtRisk)return 'funding-round';
    if(fundingInterestAtRisk)return 'funding-interest';
    if(mode!=='studio'||!user)return false;
    const profile=profileSignOutWarning.current,proposal=proposalDraftWarning.current;
    return gameDraftAtRisk||(profile?.userId===user.id&&profile.warn)||(proposal?.userId===user.id&&proposal.warn);
  });
  useEffect(()=>{
    if(!gameDraftAtRisk&&!fundingRoundAtRisk&&!fundingInterestAtRisk)return;
    const warn=event=>{event.preventDefault();event.returnValue=''};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[gameDraftAtRisk,fundingRoundAtRisk,fundingInterestAtRisk]);
  const [registrationRoundFilter, setRegistrationRoundFilter] = useState('');
  const [registrationSearch, setRegistrationSearch] = useState('');
  const [roundSearch, setRoundSearch] = useState('');
  const [submissionSearch,setSubmissionSearch] = useState(''), [submissionStatus,setSubmissionStatus] = useState(''), [studioJump,setStudioJump] = useState(null);
  const [adminSearch,setAdminSearch] = useState(''), [adminJump,setAdminJump] = useState(null);
  async function load(u) {
    if (!client || (u?.id || null) !== sessionUserId.current) return;
    const generation = ++loadGeneration.current;
    if (mode === 'funding') { roundSnapshot.current.invalidate(); roundCheckedRef.current=false; cancelInterestChecks(); setInterestChecks({}); }
    if (mode === 'studio' || mode === 'admin') proposalContext.current.invalidate();
    if (mode === 'admin') adminSnapshot.current.invalidate();
    if (mode === 'studio') submissionFence.current.invalidateCheck();
    setAdminJump(null); setStudioJump(null);
    loadScope.current?.cancel();
    const scope = createStudioLoadScope(); loadScope.current = scope;
    let stage = 'access', loadedSubmissions = null;
    const checkReconcileIds = mode === 'studio' ? new Set(reconcileFences.current.keys()) : new Set();
    if(checkReconcileIds.size) updateReconcileFences(map=>{for(const [id,w] of map) if(checkReconcileIds.has(id)) map.set(id,{...w,checked:false}); return map;});
    const checkPublicationIds = mode === 'studio' ? new Set(publicationFences.current.keys()) : new Set();
    if (checkPublicationIds.size) updatePublicationFences(map=>{for (const [id,w] of map) if(checkPublicationIds.has(id)) map.set(id,{...w,checked:false}); return map;});
    const checkRoundFence = mode === 'funding' && roundUncertainRef.current;
    const checkRoundCreates = mode === 'funding' ? roundCreateFence.current.snapshot() : new Map();
    const checkCloseIds = mode === 'funding' ? new Set(closeFences.current.keys()) : new Set();
    if (checkCloseIds.size) updateCloseFences(map=>{for (const [id,w] of map) map.set(id,{...w,checked:false}); return map;});
    if (checkRoundFence) setRoundChecked(false);
    setAdminAccessTimeout(false); setSubmitChecked(false);
    if(mode==='admin'){rejectionFence.current.beginRefresh();prCreateFence.current.beginRefresh();prManageFence.current.beginRefresh();setUncertainRejections(prev=>Object.fromEntries(Object.keys(prev).map(id=>[id,false])));setUncertainPrCreates(prev=>Object.fromEntries(Object.keys(prev).map(id=>[id,false])));setUncertainPrActions(prev=>Object.fromEntries(Object.keys(prev).map(id=>[id,false])));}
    setStudioLoadError(null); setAdminLoadError(null); setFundingRoundError(null); setFundingRegistrationError(mode === 'funding' && u ? {key:27,detail:'__not_refreshed__'} : null); setHistoryError(mode === 'studio' && u ? '__not_refreshed__' : null);
    setPublication({}); setObservationError(mode === 'studio' && u ? '__not_refreshed__' : null); setReconciliations({});
    setDataLoading(true);
    try {
    let admin = false;
    if (u) {
      const result = await scope.wait(() => client.rpc('game9k_is_admin').abortSignal(scope.signal));
      if (generation !== loadGeneration.current) return;
      admin = result.data === true && !result.error;
      if (mode === 'admin') { if (!result.error) retainedAdminProfile.current=admin; proposalContext.current.setAdmin(admin); }
      setAdminAccess(result.error ? 'error' : admin ? 'allowed' : 'denied');
    } else setAdminAccess('checking');
    if (mode === 'admin' && !admin) updatePrHeads({});
    setIsAdmin(admin);
    if (mode === 'funding') {
      stage = 'fundingRounds';
      const {data,error} = validateFundingRounds(await fetchAllPages((start,end) => client.from('game9k_funding_rounds').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end),500,scope.signal));
      if (generation !== loadGeneration.current) return;
      setFundingRoundError(error ? { key: 26, detail: error.message } : null);
      if (!error) { roundSnapshot.current.install(data,admin); setItems(data || []); if(admin && checkRoundCreates.size){roundCreateFence.current.observe(checkRoundCreates,data);setRoundCreateWarnings(roundCreateFence.current.warnings())} if (admin && checkRoundFence && roundUncertainRef.current) { roundCheckedRef.current=true; setRoundChecked(true); } if (admin && checkCloseIds.size) updateCloseFences(map=>{for (const [id,w] of map) if(checkCloseIds.has(id)){if(w.confirmed && data.some(item=>item.id===id && item.status==='closed'))map.delete(id);else if(!w.confirmed)map.set(id,{...w,checked:data.some(item=>item.id===id && item.status==='open')});} return map;}); }
      if (admin) { stage = 'fundingRegistrations'; const result = validateFundingRegistrations(await fetchAllPages((start,end) => client.from('game9k_funding_interest').select('id,round_id,contact,message,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end),500,scope.signal)); if (generation !== loadGeneration.current) return; setFundingRegistrationError(result.error ? { key: 27, detail: result.error.message } : null); if (!result.error) setRegistrations(result.data || []); } else { setRegistrations([]); setFundingRegistrationError(null); }
    } else if (u && mode !== 'account' && (mode !== 'admin' || admin)) {
      stage = 'submissions';
      const {data,error} = (mode === 'admin' ? validateAdminSubmissions : validateSubmissions)(await fetchAllPages((start,end) => {
        // Studio needs its own workflow data, not the administrative PR link.
        const query = mode === 'studio'
          ? client.from('game9k_submissions').select('id,studio_name,titolo,url,img,desc,categoria,status,rejection_reason,created_at,studio_profile_id').eq('studio_user_id', u.id)
          : client.rpc('game9k_admin_submissions');
        return query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end);
      },500,scope.signal));
      if (generation !== loadGeneration.current) return;
      if (error) { if (mode === 'studio') setStudioLoadError(error.message || 'Unavailable'); else { setAdminLoadError(error.message); updatePrHeads({}); } } else { if (mode === 'studio') { proposalContext.current.installGames(data); setStudioLoadError(null); loadedSubmissions = data || []; setReconcileRefreshWarnings(prev=>retainUnconfirmed(prev,loadedSubmissions)); if(checkReconcileIds.size) updateReconcileFences(map=>{for(const [id,w] of map) if(checkReconcileIds.has(id)) map.set(id,{...w,checked:loadedSubmissions.some(item=>item.id===id && ['pr_open','pr_closed','pr_merged'].includes(item.status))}); return map;}); } else { loadedSubmissions=data; adminSnapshot.current.install(data); setAdminLoadError(null); updatePrHeads(prev=>retainReviewedHeads(prev,data)); rejectionFence.current.observe(generation,id=>data.some(item=>item.id===id && item.status==='pending' && !item.pr_url)); prCreateFence.current.observe(generation,id=>data.some(item=>item.id===id && ['pending','pr_creating'].includes(item.status) && !item.pr_url)); setUncertainRejections(prev=>Object.fromEntries(Object.keys(prev).map(id=>[id,rejectionFence.current.checked(id)]))); setUncertainPrCreates(prev=>Object.fromEntries(Object.keys(prev).map(id=>[id,prCreateFence.current.checked(id)]))); } setItems(data || []); }
      if (mode === 'studio') {
        stage = 'history';
        const result = validateSubmissionEvents(await fetchAllPages((start,end) => client.from('game9k_submission_history').select('id,submission_id,event_type,status,note,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,end),500,scope.signal));
        if (generation !== loadGeneration.current) return;
        setHistoryError(result.error?.message || null);
        setHistory(result.error ? [] : result.data || []);
        stage = 'observations';
        const observations = validatePublicationObservations(await fetchAllPages((start,end) => client.from('game9k_publication_observations').select('submission_id,verified,checked_at').order('submission_id').range(start,end),500,scope.signal));
        if (generation !== loadGeneration.current) return;
        if (observations.error) setObservationError(observations.error.message || 'Unavailable');
        else { setObservationError(null); setPublication(Object.fromEntries((observations.data || []).map(row=>[row.submission_id,{state:row.verified ? 'verified' : 'pending',checkedAt:row.checked_at}]))); if(loadedSubmissions && checkPublicationIds.size) updatePublicationFences(map=>{for(const [id,w] of map) if(checkPublicationIds.has(id)) map.set(id,{...w,checked:loadedSubmissions.some(item=>item.id===id && item.status==='pr_merged')}); return map;}); }
      }
    } else { setItems([]); setHistory([]); setHistoryError(null); }
    } catch (error) {
      if (generation !== loadGeneration.current) return;
      const detail = scope.didTimeout() ? '__timeout__' : error?.message || 'Unavailable';
      if (stage === 'access') { setIsAdmin(false); setRegistrations([]); updatePrHeads({}); }
      if (stage === 'observations') setObservationError(detail);
      else if (stage === 'history') setHistoryError(detail);
      else if (stage === 'fundingRegistrations') setFundingRegistrationError({key:27,detail});
      else if (mode === 'studio') setStudioLoadError(detail);
      else if (mode === 'admin') { updatePrHeads({}); if (stage === 'access') { setAdminAccess('error'); setAdminAccessTimeout(scope.didTimeout()); } else setAdminLoadError(detail); }
      else if (mode === 'funding') setFundingRoundError({key:26,detail});
      else setAuthMessage({detail:loadDetail(detail)});
    } finally {
      // Only the newest load may clear its own spinner; an older request can
      // remain stalled indefinitely and must not block a newer account.
      scope.finish(); if (loadScope.current === scope) loadScope.current = null;
      if (generation === loadGeneration.current) setDataLoading(false);
    }
    return generation === loadGeneration.current ? loadedSubmissions : null;
  }
  useEffect(() => {
    if (!client) return;
    // OAuth providers can redirect back with an error rather than returning it to the initial call.
    const current = new URL(window.location.href);
    const hash = new URLSearchParams(current.hash.replace(/^#/, ''));
    const oauthError = current.searchParams.get('error_description') || hash.get('error_description');
    if (oauthError) {
      setAuthMessage({ key: 13, detail: oauthError });
      current.searchParams.delete('error'); current.searchParams.delete('error_code'); current.searchParams.delete('error_description');
      current.hash = ''; window.history.replaceState(null, '', current.pathname + current.search);
    }
    let stop;
    const fence = createStudioActionFence(); actionFence.current = fence;
    const gate = createStudioActionGate(); actionGate.current = gate;
    const itemGate = createStudioItemActionGate(); itemActionGate.current = itemGate;
    try {
      stop = observeStudioSession({
        auth: client.auth,
        onSession: next => {
          setSessionError(false);
          sessionEventRevision.current += 1;
          updateOwnedStudio(null);
          if (mode === 'funding') { roundSnapshot.current.invalidate(); roundCheckedRef.current=false; cancelInterestChecks(); setInterestChecks({}); }
          if (mode === 'studio') submissionFence.current.invalidateCheck();
          if (mode === 'admin') { adminSnapshot.current.invalidate(); rejectionFence.current.beginRefresh(); prCreateFence.current.beginRefresh(); prManageFence.current.beginRefresh(); }
          proposalContext.current.invalidate();
          const id = next?.id || null;
          if (fence.update(id)) {
            setSessionEpoch(epoch=>epoch+1);
            gate.reset(); retainedAdminProfile.current=false; profileSignOutWarning.current=null; proposalDraftWarning.current=null; itemGate.reset(); setItemActionsBusy({}); setItemActionOutdated({}); setReconcileRefreshWarnings([]);
            // Account-specific unsaved fields must not follow a different user.
            setForm({studio_name:'',titolo:'',url:'',img:'',desc:'',categoria:'puzzle'});
            setRound({studio_name:'',game_title:'',version:'',description:'',status:'draft'});
            setReasons({}); setInterest({}); setContacts({}); confirmedInterestIds.current.clear(); setConfirmedInterest({}); setApprovalNotes({}); setRegistrationRoundFilter(''); setRegistrationSearch(''); setRoundSearch(''); setSubmissionSearch(''); setSubmissionStatus(''); setStudioJump(null); setAdminSearch(''); setAdminJump(null);
            submissionWriteScope.current?.cancel(); rejectionWriteScope.current?.cancel(); prWriteScope.current?.cancel(); interestWriteScope.current?.cancel(); roundWriteScope.current?.cancel(); roundCloseScope.current?.cancel(); cancelReconcileChecks(); reconcileFences.current=new Map(); setReconcileWarnings([]); cancelPublicationChecks(); publicationFences.current=new Map(); setPublicationWarnings([]); cancelInterestChecks(); uncertainInterestIds.current.clear(); observedInterestIds.current.clear(); setInterestChecks({});
            setAdminMessage(null); rejectionFence.current.reset(); prCreateFence.current.reset(); prManageFence.current.reset(); setUncertainRejections({}); setUncertainPrCreates({}); setUncertainPrActions({}); setAdminLoadError(null); setStudioMessage(null); setSubmitChecked(false); submissionFence.current.reset(); setStudioLoadError(null); setFundingRoundMessage(null); roundCreateFence.current.reset(); setRoundCreateWarnings([]); roundUncertainRef.current=false; setRoundUncertain(false); setRoundChecked(false); setFundingInterestMessages({}); setDiscardedInterestId(null); closeFences.current=new Map(); setCloseWarnings([]); setFundingCloseMessages({}); setFundingRoundError(null); setFundingRegistrationError(null); setAuthMessage(null); setMessage(''); setEmail(''); setPassword(''); setBusy(false);
          }
          sessionUserId.current = id;
          loadScope.current?.cancel();
          loadGeneration.current += 1; setDataLoading(true); setItems([]); setHistory([]); setHistoryError(null); setPublication({}); setObservationError(null); setRegistrations([]); updatePrHeads({}); setReconciliations({}); setAdminAccess('checking'); setIsAdmin(false); setUser(next); setSessionReady(true);
        },
        onError: () => { updateOwnedStudio(null); adminSnapshot.current.invalidate(); proposalContext.current.invalidate(); if (mode === 'funding') { roundSnapshot.current.invalidate(); roundCheckedRef.current=false; cancelInterestChecks(); setInterestChecks({}); } loadScope.current?.cancel(); loadGeneration.current += 1; setSessionError(true); setSessionReady(true); setDataLoading(false); },
        load: next => { void load(next); }
      });
    } catch { setSessionError(true); setSessionReady(true); setDataLoading(false); }
    return () => { retainedAdminProfile.current=false; roundCreateFence.current.reset(); submissionFence.current.reset(); adminSnapshot.current.invalidate(); proposalContext.current.invalidate(); loadScope.current?.cancel(); submissionWriteScope.current?.cancel(); rejectionWriteScope.current?.cancel(); prWriteScope.current?.cancel(); cancelInterestChecks(); cancelPublicationChecks(); cancelReconcileChecks(); interestWriteScope.current?.cancel(); roundWriteScope.current?.cancel(); roundCloseScope.current?.cancel(); itemGate.dispose(); if (itemActionGate.current === itemGate) itemActionGate.current = null; gate.dispose(); if (actionGate.current === gate) actionGate.current = null; fence.dispose(); if (actionFence.current === fence) actionFence.current = null; sessionUserId.current = null; loadGeneration.current += 1; stop?.(); };
  }, [mode]);
  function actionIsCurrent() { return renderSessionGuard?.() ? renderSessionGuard : null; }
  // The child can outlive an auth event or parent refresh until React renders.
  // Check the parent's synchronous state at the moment an action is invoked.
  function proposalContextReady(expected,admin,game,guard) {
    if (!guard?.() || !expected || sessionUserId.current!==expected || !actionFence.current?.capture(expected) || loadScope.current) return false;
    if (admin) return mode==='admin' && proposalContext.current.canReview();
    return mode==='studio' && proposalContext.current.hasGames() && (!game || proposalContext.current.matchesGame(game));
  }
  async function auth(action) {
    const current=actionIsCurrent(); if (!current) return;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setMessage(''); setAuthMessage(null);
    try {
      const {error,data} = action === 'signup' ? await client.auth.signUp({email,password}) : await client.auth.signInWithPassword({email,password});
      if (current()) setAuthMessage(error ? { detail: error.message } : { key: action === 'signup' && !data.session ? 15 : 16 });
    } catch (error) { if (current()) setAuthMessage({detail:error?.message || null}); }
    finally { release(); if (current()) setBusy(false); }
  }
  async function googleAuth() {
    const current=actionIsCurrent(); if (!current) return;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setMessage(''); setAuthMessage(null);
    try { await beginGoogleSignIn(client, window.location.origin, mode); }
    catch (error) { if (current()) setAuthMessage({ key: 13, detail: error.message || null, fallback: 14 }); }
    finally { release(); if (current()) setBusy(false); }
  }
  async function signOut() {
    const current=actionIsCurrent(); if (!current || !user) return;
    const warning=profileSignOutWarning.current;
    const profileAtRisk=warning?.userId===user.id && warning.warn;
    const proposalAtRisk=proposalDraftWarning.current?.userId===user.id && proposalDraftWarning.current.warn;
    const prompt=fundingRoundAtRisk?fundingRoundSignOut:fundingInterestAtRisk?fundingInterestSignOut:gameDraftAtRisk||proposalAtRisk?gameSignOutConfirm:profileAtRisk?profileSignOutConfirm:null;
    if (prompt && !window.confirm(prompt[lang] || prompt.en)) return;
    if (!current()) return;
    const release=actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setAuthMessage({signOutPending:true});
    const scope=createStudioLoadScope();
    try {
      const {error}=await scope.wait(()=>{if(!current())throw Error('Session changed');return client.auth.signOut()});
      if (current()) setAuthMessage(error ? {signOutUncertain:true} : null);
    } catch { if (current()) setAuthMessage({signOutUncertain:true}); }
    finally { scope.finish(); release(); if (current()) setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault(); const current=actionIsCurrent(), captured=ownedStudioRef.current; if (!current || !user || studioMessage?.uncertain || submissionFence.current.blocksWrite() || !captured || captured.userId!==user.id || captured.sessionRevision!==sessionEventRevision.current || !captured.profile || captured.profile.status==='suspended') return;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setMessage(''); setStudioMessage({pending:true}); setSubmitChecked(false);
    const scope=createStudioLoadScope(); submissionWriteScope.current=scope; let dispatched=false;
    try {
      const textField = ['titolo','desc'].find(field=>!form[field].trim());
      if (textField) { setStudioMessage({error:true,invalidText:true,invalidField:textField}); return; }
      const urlField = ['url','img'].find(field=>!isStudioInputUrl(form[field]));
      if (urlField) { setStudioMessage({error:true,invalidUrl:true,invalidField:urlField}); return; }
      const result = await scope.wait(()=>{if(!current()||ownedStudioRef.current!==captured||captured.sessionRevision!==sessionEventRevision.current)throw Error('Profile changed');dispatched=true;return client.from('game9k_submissions').insert({...form,studio_name:captured.profile.name,studio_user_id:user.id}).abortSignal(scope.signal)});
      if (!current()) return;
      // A failed response cannot prove whether the insert reached the server.
      if (!isExpectedMinimalInsert(result)) { submissionFence.current.uncertain(); setStudioMessage({ uncertain: true }); return; }
      submissionFence.current.confirmed(); setStudioMessage({ success: true });
      setForm({studio_name:'',titolo:'',url:'',img:'',desc:'',categoria:'puzzle'});
      try { await load(user); } catch { if (current()) setStudioLoadError('Unavailable'); }
    } catch { if (current()) { if(dispatched){submissionFence.current.uncertain();setStudioMessage({uncertain:true})}else setStudioMessage({profileChanged:true}) } }
    finally { scope.finish(); if (submissionWriteScope.current===scope) submissionWriteScope.current=null; release(); if (current()) setBusy(false); }
  }
  async function checkUncertainSubmission() {
    const current=actionIsCurrent(); if (!current || !user || !studioMessage?.uncertain || !submissionFence.current.isUncertain() || loadScope.current || !actionGate.current?.isAvailable()) return;
    setSubmitChecked(false);
    const refreshing=load(user), generation=loadGeneration.current;
    const result=await refreshing;
    if (current() && generation===loadGeneration.current && !loadScope.current && Array.isArray(result) && submissionFence.current.isUncertain()) { submissionFence.current.acceptCheck(); setSubmitChecked(true); }
  }
  async function reject(id) {
    const current=actionIsCurrent(); if (!current || !user || !isAdmin || loadScope.current || adminLoadError || rejectionFence.current.has(id) || prCreateFence.current.has(id) || Object.hasOwn(uncertainRejections,id) || Object.hasOwn(uncertainPrCreates,id) || !items.some(item=>item.id===id && item.status==='pending' && item.pr_url===null && adminSnapshot.current.matches(item))) return;
    const generation=loadGeneration.current;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setAdminMessage(null);
    const scope=createStudioLoadScope(); rejectionWriteScope.current=scope; let dispatched=false;
    const markUncertain=()=>{rejectionFence.current.mark(id,loadGeneration.current);setUncertainRejections(prev=>({...prev,[id]:false}));setAdminMessage({rejectionUncertain:true,itemId:id});};
    try {
      const result = await scope.wait(()=>{if(!current() || loadScope.current || generation!==loadGeneration.current)throw Error('Context changed');dispatched=true;return client.rpc('game9k_reject_submission',{submission_id:id,reason:reasons[id] || ''}).abortSignal(scope.signal)});
      if (!current()) return;
      if (generation!==loadGeneration.current || !isExpectedVoidWrite(result)) { markUncertain(); return; }
      setAdminMessage({ key: 2, itemId: id });
      try { await load(user); } catch { if (current()) setAdminLoadError('Unavailable'); }
    } catch { if (current() && dispatched) markUncertain(); }
    finally { scope.finish(); if (rejectionWriteScope.current===scope) rejectionWriteScope.current=null; release(); if (current()) setBusy(false); }
  }
  async function createPR(id) {
    const current=actionIsCurrent(); if (!current || !user || !isAdmin || loadScope.current || adminLoadError || rejectionFence.current.has(id) || prCreateFence.current.has(id) || Object.hasOwn(uncertainRejections,id) || Object.hasOwn(uncertainPrCreates,id) || !items.some(item=>item.id===id && ['pending','pr_creating'].includes(item.status) && item.pr_url===null && adminSnapshot.current.matches(item))) return;
    const generation=loadGeneration.current;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setAdminMessage(null);
    const scope=createStudioLoadScope(60000); prWriteScope.current=scope;
    let dispatched = false;
    try {
      const {data} = await scope.wait(()=>client.auth.getSession());
      if (!current() || loadScope.current || generation !== loadGeneration.current) return;
      if (!data.session?.access_token || data.session?.user?.id !== user.id) { setAdminMessage({ key: 3, itemId: id }); return; }
      const {response,result} = await scope.wait(async()=>{if (!current() || loadScope.current || generation !== loadGeneration.current) throw Error('Context changed');dispatched = true;const response=await fetch('/api/admin/create-pr/', {method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${data.session.access_token}`}, body:JSON.stringify({id}),signal:scope.signal});return {response,result:await response.json()}});
      if (!current()) return;
      if (generation !== loadGeneration.current || !response.ok || typeof result?.url !== 'string' || !/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/.test(result.url)) { prCreateFence.current.mark(id,loadGeneration.current); setUncertainPrCreates(prev=>({...prev,[id]:false})); setAdminMessage({ uncertain: true, createUncertain:true, itemId: id }); return; }
      setAdminMessage({ key: 5, itemId: id });
    } catch { if (current() && (dispatched || generation === loadGeneration.current)) {if(dispatched){prCreateFence.current.mark(id,loadGeneration.current);setUncertainPrCreates(prev=>({...prev,[id]:false}));}setAdminMessage(dispatched ? {uncertain:true,createUncertain:true,itemId:id} : {key:3,itemId:id});} }
    finally { try { if (current() && generation === loadGeneration.current) { try { await load(user); } catch (error) { if (current()) setAdminLoadError(error?.message || 'Unavailable'); } } } finally { scope.finish(); if(prWriteScope.current===scope)prWriteScope.current=null; release(); if (current()) setBusy(false); } }
  }
  async function managePR(item, action) {
    const current=actionIsCurrent(); if (!current || !user || !isAdmin || loadScope.current || adminLoadError || !items.some(row=>row.id===item.id && row.status===item.status && row.pr_url===item.pr_url && adminSnapshot.current.matches(row))) return;
    const generation=loadGeneration.current;
    const reason = (reasons[item.id] || '').trim(), sha = reviewedHead(prHeads,item);
    if (action !== 'sync' && (prManageFence.current.has(item.id) || Object.hasOwn(uncertainPrActions,item.id))) return;
    if (action === 'sync' && !prManageFence.current.matchesTarget(item.id,item.pr_url)) return;
    if (action === 'close' && (!reason || !window.confirm(at[22].replace('{game}', item.titolo)))) return;
    if (action === 'merge' && (!sha || !window.confirm(at[23].replace('{game}', item.titolo)))) return;
    if (!current() || loadScope.current || generation !== loadGeneration.current || (action==='merge' && reviewedHead(prHeadsRef.current,item)!==sha)) return;
    const release = actionGate.current?.acquire(); if (!release) return;
    setBusy(true); setAdminMessage(null);
    const scope=createStudioLoadScope(60000); prWriteScope.current=scope;
    let dispatched = false, confirmedSync = false;
    try {
      const {data} = await scope.wait(()=>client.auth.getSession());
      if (!current()) return;
      if (loadScope.current || generation !== loadGeneration.current || (action==='merge' && reviewedHead(prHeadsRef.current,item)!==sha)) return;
      if (!data.session?.access_token || data.session?.user?.id !== user.id) { setAdminMessage({ key: 3, itemId: item.id }); return; }
      const {response,result} = await scope.wait(async()=>{if (!current() || loadScope.current || generation !== loadGeneration.current || (action==='merge' && reviewedHead(prHeadsRef.current,item)!==sha)) throw Error('Context changed');dispatched = true;const response=await fetch('/api/admin/manage-pr/', {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({id:item.id,action,reason,sha,expectedUrl:item.pr_url,note:approvalNotes[item.id] || ''}),signal:scope.signal});return {response,result:await response.json()}});
      if (!current()) return;
      if (generation !== loadGeneration.current) { updatePrHeads(prev=>({...prev,[item.id]:null})); prManageFence.current.mark(item.id,loadGeneration.current,item.pr_url); setUncertainPrActions(prev=>({...prev,[item.id]:false})); setAdminMessage({ uncertain:true,manageUncertain:true,itemId:item.id }); return; }
      if (!response.ok || !validManagePRResponse(result,item.pr_url)) { updatePrHeads(prev=>({...prev,[item.id]:null})); prManageFence.current.mark(item.id,loadGeneration.current,item.pr_url); setUncertainPrActions(prev=>({...prev,[item.id]:false})); setAdminMessage({ uncertain: true,manageUncertain:true, itemId: item.id }); return; }
      confirmedSync=action==='sync' && result.status==='pr_open';
      updatePrHeads(prev=>({...prev,[item.id]:result.status === 'pr_open' ? {url:result.url,sha:result.sha} : null}));
      setAdminMessage({ key: action === 'sync' ? 7 : result.status === 'pr_merged' ? 8 : result.status === 'pr_closed' ? 9 : 10, itemId: item.id, commentFailed: result.commentFailed === true });
    } catch { if (current() && (dispatched || generation === loadGeneration.current)) { if (dispatched) {updatePrHeads(prev=>({...prev,[item.id]:null}));prManageFence.current.mark(item.id,loadGeneration.current,item.pr_url); setUncertainPrActions(prev=>({...prev,[item.id]:false}));} setAdminMessage(dispatched ? {uncertain:true,manageUncertain:true,itemId:item.id} : {key:3,itemId:item.id}); } }
    finally { try { if (current() && generation === loadGeneration.current) { try { const refreshing=load(user), refreshGeneration=loadGeneration.current; const refreshed=await refreshing; if(confirmedSync && current() && refreshGeneration===loadGeneration.current && !loadScope.current && Array.isArray(refreshed) && refreshed.some(row=>row.id===item.id && row.status==='pr_open' && row.pr_url===item.pr_url)) { prManageFence.current.observeOne(item.id,refreshGeneration,true); setUncertainPrActions(prev=>Object.hasOwn(prev,item.id)?{...prev,[item.id]:prManageFence.current.checked(item.id)}:prev); } } catch (error) { if (current()) setAdminLoadError(error?.message || 'Unavailable'); } } } finally { scope.finish(); if(prWriteScope.current===scope)prWriteScope.current=null; release(); if (current()) setBusy(false); } }
  }
  async function reconcileSubmission(item) {
    const current = actionIsCurrent(); if (!current || !user || loadScope.current || studioLoadError || reconcileFences.current.has(item.id) || !items.some(row=>row.id===item.id && row.status===item.status && ['pr_open','pr_closed','pr_merged'].includes(row.status))) return;
    const release = itemActionGate.current?.acquire(item.id); if (!release) return;
    const scope = createStudioLoadScope(); reconcileScopes.current.set(item.id,scope);
    setItemActionOutdated(prev=>{const next={...prev}; delete next[item.id]; return next;});
    setItemActionsBusy(prev=>({...prev,[item.id]:'reconcile'}));
    const generation=loadGeneration.current;
    let expectedGeneration = generation;
    setReconciliations(prev=>({...prev,[item.id]:'checking'}));
    try {
      const {data,error}=await scope.wait(()=>client.functions.invoke('reconcile-submission',{body:{id:item.id},signal:scope.signal}));
      scope.finish();
      if (error || !['pr_open','pr_closed','pr_merged'].includes(data?.status)) throw new Error('Reconciliation unavailable');
      if (generation !== loadGeneration.current) return;
      expectedGeneration = generation + 1;
      const refreshed=await load(user);
      // The Edge operation and the list read are separate. Never imply that
      // the displayed list is current if the refresh failed or disagrees.
      if (current() && generation + 1 === loadGeneration.current) {
        if (hasMatchingSubmission(refreshed,item.id,data.status)) { setReconcileRefreshWarnings(prev=>prev.filter(entry=>entry.id!==item.id)); setReconciliations(prev=>({...prev,[item.id]:'success'})); }
        else setReconcileRefreshWarnings(prev=>recordUnconfirmed(prev,item.id,data.status,item.titolo));
      }
    } catch {
      if (current()) { updateReconcileFences(map=>map.set(item.id,{id:item.id,title:item.titolo,checked:false})); if(generation === loadGeneration.current) setReconciliations(prev=>({...prev,[item.id]:'error'})); }
    } finally { scope.finish(); if(reconcileScopes.current.get(item.id)===scope)reconcileScopes.current.delete(item.id); if (release() && current()) { if (expectedGeneration !== loadGeneration.current) setItemActionOutdated(prev=>({...prev,[item.id]:true})); setItemActionsBusy(prev=>{const next={...prev}; delete next[item.id]; return next;}); } }
  }
  async function checkPublication(item) {
    const current = actionIsCurrent(); if (!current || !user || loadScope.current || studioLoadError || publicationFences.current.has(item.id) || reconcileFences.current.has(item.id) || !items.some(row=>row.id===item.id && row.status==='pr_merged')) return;
    const release = itemActionGate.current?.acquire(item.id); if (!release) return;
    const scope = createStudioLoadScope(); publicationScopes.current.set(item.id,scope);
    setItemActionOutdated(prev=>{const next={...prev}; delete next[item.id]; return next;});
    setItemActionsBusy(prev=>({...prev,[item.id]:'publication'}));
    const generation = loadGeneration.current;
    setPublication(prev=>({...prev,[item.id]:{state:'checking'}}));
    try {
      const {data:result,error} = await scope.wait(()=>client.functions.invoke('check-publication', {body:{id:item.id},signal:scope.signal}));
      if (error || typeof result?.verified !== 'boolean' || typeof result.checkedAt !== 'string' || Number.isNaN(Date.parse(result.checkedAt))) throw new Error('Verification unavailable');
      if (!current() || generation !== loadGeneration.current) return;
      setPublication(prev=>({...prev,[item.id]:{state:result.verified ? 'verified' : 'pending',checkedAt:result.checkedAt}}));
    } catch {
      if (current()) { updatePublicationFences(map=>map.set(item.id,{id:item.id,title:item.titolo,checked:false})); if(generation === loadGeneration.current) setPublication(prev=>({...prev,[item.id]:{state:'error'}})); }
    } finally {
      scope.finish(); if (publicationScopes.current.get(item.id)===scope) publicationScopes.current.delete(item.id);
      if (release() && current()) { if (generation !== loadGeneration.current) setItemActionOutdated(prev=>({...prev,[item.id]:true})); setItemActionsBusy(prev=>{const next={...prev}; delete next[item.id]; return next;}); }
    }
  }
  async function addRound(e) {
    e.preventDefault(); const current=actionIsCurrent(); if (!current || !user || !isAdmin || !roundSnapshot.current.isAdmin() || dataLoading || loadScope.current || fundingRoundError || roundUncertainRef.current || roundCreateFence.current.blocks(round)) return;
    const release = actionGate.current?.acquire(); if (!release) return;
    const scope = createStudioLoadScope(); roundWriteScope.current = scope;
    setBusy(true); setFundingRoundMessage({ pending: true }); let dispatched=false,knownRoundIds=null;
    try {
      const result = await scope.wait(() => {
        if (!current() || !roundSnapshot.current.isAdmin() || loadScope.current || roundUncertainRef.current || roundCreateFence.current.blocks(round)) throw Error('Context changed');
        knownRoundIds=roundSnapshot.current.ids();dispatched=true; return client.from('game9k_funding_rounds').insert(round).abortSignal(scope.signal);
      });
      if (!current()) return;
      if (!isExpectedMinimalInsert(result)) { roundUncertainRef.current=true; roundCheckedRef.current=false; setRoundUncertain(true); setRoundChecked(false); setFundingRoundMessage({ uncertain: true }); return; }
      roundCreateFence.current.add(round,knownRoundIds);setRoundCreateWarnings(roundCreateFence.current.warnings());
      setFundingRoundMessage({ key: 29 });
      setRound({studio_name:'',game_title:'',version:'',description:'',status:'draft'});
      try { await load(user); } catch { if (current()) setFundingRoundError({key:26,detail:'Unavailable'}); }
    } catch { if (current()) { if(dispatched){roundUncertainRef.current=true; roundCheckedRef.current=false; setRoundUncertain(true); setRoundChecked(false); setFundingRoundMessage({uncertain:true});}else setFundingRoundMessage(null); } }
    finally { scope.finish(); if (roundWriteScope.current === scope) roundWriteScope.current = null; release(); if (current()) setBusy(false); }
  }
  async function closeFundingRound(item) {
    const current=actionIsCurrent(); if (!current || !user || !isAdmin || !roundSnapshot.current.isAdmin() || !roundSnapshot.current.isOpen(item.id) || item.status!=='open' || dataLoading || loadScope.current || fundingRoundError || closeFences.current.has(item.id)) return;
    const release=actionGate.current?.acquire(); if (!release) return;
    try {
      const question=fundingClose[lang][1].replace(/\{(game|version)\}/g,(_,field)=>field==='game'?item.game_title:item.version);
      if (!window.confirm(question) || !current() || !roundSnapshot.current.isAdmin() || !roundSnapshot.current.isOpen(item.id) || loadScope.current || closeFences.current.has(item.id)) return;
      setBusy(true); setFundingCloseMessages(prev=>{const next={...prev};delete next[item.id];return next});
      const scope=createStudioLoadScope(); roundCloseScope.current=scope;let dispatched=false;
      try {
        const result=await scope.wait(()=>{
          if(!current()||!roundSnapshot.current.isAdmin()||!roundSnapshot.current.isOpen(item.id)||loadScope.current||closeFences.current.has(item.id))throw Error('Context changed');
          dispatched=true;return client.rpc('game9k_close_funding_round',{p_round_id:item.id,p_expected_admin_id:user.id}).abortSignal(scope.signal);
        });
        if (!current()) return;
        if (!isExpectedVoidWrite(result)) {updateCloseFences(map=>map.set(item.id,{id:item.id,title:item.game_title,version:item.version,checked:false}));return}
        updateCloseFences(map=>map.set(item.id,{id:item.id,title:item.game_title,version:item.version,confirmed:true}));
        setFundingCloseMessages(prev=>({...prev,[item.id]:'done'}));
        await load(user);
      } catch {if(dispatched&&current())updateCloseFences(map=>map.set(item.id,{id:item.id,title:item.game_title,version:item.version,checked:false}))}
      finally {scope.finish();if(roundCloseScope.current===scope)roundCloseScope.current=null}
    } finally {release();if(current())setBusy(false)}
  }
  function clearInterestSuccess(id) {
    setDiscardedInterestId(null);
    setFundingInterestMessages(prev=>{if(prev[id]?.key!==31)return prev;const next={...prev};delete next[id];return next});
  }
  function discardInterestDraft(id, trigger) {
    const current=actionIsCurrent();
    if (!current || !user || !actionGate.current?.isAvailable() || !interestDraftIds(contacts,interest,confirmedInterest).includes(id)) return;
    if (!window.confirm(`${fundingInterestDiscard[lang][1]}\n\n${id}`)) return;
    if (!current() || !actionGate.current?.isAvailable()) return;
    if (document.activeElement === trigger) fundingRoundsHeadingRef.current?.focus();
    setContacts(prev=>{const next={...prev};delete next[id];return next});
    setInterest(prev=>{const next={...prev};delete next[id];return next});
    clearInterestSuccess(id);
    setDiscardedInterestId(id);
  }
  async function register(id) {
    const current=actionIsCurrent(); if (!current || !user || !roundSnapshot.current.isOpen(id) || dataLoading || loadScope.current || fundingRoundError || closeFences.current.has(id) || uncertainInterestIds.current.has(id) || confirmedInterestIds.current.has(id) || observedInterestIds.current.has(id) || !items.some(item=>item.id===id && item.status==='open') || interestCheckScopes.current.has(id)) return;
    const release = actionGate.current?.acquire(); if (!release) return;
    const target=items.find(item=>item.id===id);
    const submitted={contact:contacts[id] || '',message:interest[id] || ''};
    const scope = createStudioLoadScope(); interestWriteScope.current = scope;
    interestCheckFence.current.clear(id);
    setInterestChecks(prev => { const next = {...prev}; delete next[id]; return next; });
    setBusy(true); setFundingInterestMessages(prev => ({...prev, [id]: {pending:true}}));
    let dispatched=false;
    try {
      const result = await scope.wait(() => {
        // The write is deferred to a microtask: a refresh or session event can
        // invalidate the round after the click but before transport dispatch.
        if (!current() || !roundSnapshot.current.isOpen(id) || loadScope.current || closeFences.current.has(id) || uncertainInterestIds.current.has(id) || confirmedInterestIds.current.has(id) || observedInterestIds.current.has(id)) throw Error('Context changed');
        dispatched=true;
        return client.from('game9k_funding_interest').insert({round_id:id,user_id:user.id,contact:submitted.contact.trim(),message:submitted.message}).abortSignal(scope.signal);
      });
      if (current()) { const uncertain=!isExpectedMinimalInsert(result); if (uncertain) uncertainInterestIds.current.add(id); else { confirmedInterestIds.current.add(id); setConfirmedInterest(prev=>({...prev,[id]:submitted})); } setFundingInterestMessages(prev => ({...prev, [id]: uncertain ? { uncertain: true, title: target.game_title, version: target.version } : { key: 31 }})); }
    } catch { if (current()) { if(dispatched){uncertainInterestIds.current.add(id); setFundingInterestMessages(prev => ({...prev, [id]: {uncertain:true,title:target.game_title,version:target.version}}));}else setFundingInterestMessages(prev=>{if(!prev[id]?.pending)return prev;const next={...prev};delete next[id];return next}); } }
    finally { scope.finish(); if (interestWriteScope.current === scope) interestWriteScope.current = null; release(); if (current()) setBusy(false); }
  }
  async function checkOwnInterest(id) {
    const current = actionIsCurrent();
    if (!current || !user || busy || dataLoading || loadScope.current || !roundSnapshot.current.ready() || !actionGate.current?.isAvailable() || interestCheckScopes.current.has(id)) return;
    const scope = createStudioLoadScope(); interestCheckScopes.current.set(id, scope); interestCheckFence.current.begin(id);
    setInterestChecks(prev => ({...prev, [id]:'checking'}));
    try {
      const result = await scope.wait(() => client.from('game9k_funding_interest').select('id').eq('user_id', user.id).eq('round_id', id).limit(1).abortSignal(scope.signal));
      if (!current() || interestCheckScopes.current.get(id) !== scope) return;
      const outcome = classifyInterestCheck(result);
      if (outcome === 'error') throw Error('Unavailable');
      interestCheckFence.current.finish(id,outcome);
      if(outcome==='found')observedInterestIds.current.add(id);else observedInterestIds.current.delete(id);
      setInterestChecks(prev => ({...prev, [id]:outcome}));
    } catch {
      if (current() && interestCheckScopes.current.get(id) === scope) { interestCheckFence.current.finish(id,'error'); setInterestChecks(prev => ({...prev, [id]:'error'})); }
    } finally {
      scope.finish();
      if (interestCheckScopes.current.get(id) === scope) interestCheckScopes.current.delete(id);
    }
  }
  const retryList = <button className="action-secondary" type="button" disabled={dataLoading} onClick={() => { void load(user); }}>{loadRetry[lang]}</button>;
  // Reads are point-in-time only; neither refresh nor self-check retries the write.
  const interestUncertainFeedback = id => <>{fundingUncertain[lang][1]} {retryList} <button type="button" className="action-secondary" disabled={busy || dataLoading || !roundSnapshot.current.ready() || interestChecks[id]==='checking'} onClick={()=>checkOwnInterest(id)}>{fundingSelfCheck[lang][0]}</button>{interestChecks[id] && <span role="status"> {fundingSelfCheck[lang][interestChecks[id]==='checking' ? 1 : interestChecks[id]==='found' ? 2 : interestChecks[id]==='absent' ? 3 : 4]}</span>} <button type="button" className="action-secondary" disabled={busy || dataLoading || !!fundingRoundError || interestChecks[id]!=='absent' || !items.some(item=>item.id===id && item.status==='open')} onClick={()=>{if(!busy && actionGate.current?.isAvailable() && roundSnapshot.current.isOpen(id) && !loadScope.current && !fundingRoundError && !interestCheckScopes.current.has(id) && interestCheckFence.current.permitsUnlock(id) && interestChecks[id]==='absent' && items.some(item=>item.id===id && item.status==='open') && uncertainInterestIds.current.has(id)){uncertainInterestIds.current.delete(id);interestCheckFence.current.clear(id);setFundingInterestMessages(prev=>{const next={...prev};delete next[id];return next});setInterestChecks(prev=>{const next={...prev};delete next[id];return next})}}}>{submitUnlock[lang]}</button></>;
  const adminQuery=adminSearch.trim().toLowerCase();
  const adminMatches=items.filter(item=>!adminQuery||[item.titolo,item.studio_name].some(value=>typeof value==='string'&&value.toLowerCase().includes(adminQuery)));
  const adminQueueItems=adminMatches.filter(item=>!item.pr_url),adminPrItems=adminMatches.filter(item=>item.pr_url);
  const submissionQuery=submissionSearch.trim().toLowerCase();
  const filteredSubmissions=items.filter(item=>(!submissionStatus||item.status===submissionStatus)&&(!submissionQuery||[item.titolo,item.studio_name].some(value=>typeof value==='string'&&value.toLowerCase().includes(submissionQuery))));
  const roundQuery = roundSearch.trim().toLowerCase();
  const filteredRounds = items.filter(item=>!roundQuery || [item.game_title,item.studio_name,item.version].some(value=>typeof value==='string' && value.toLowerCase().includes(roundQuery)));
  const registrationRoundsReady = !dataLoading && !fundingRoundError;
  const registrationRoundIds = [...new Set([...registrations.map(r=>r.round_id),registrationRoundFilter].filter(id=>typeof id==='string' && id))];
  const registrationQuery = registrationSearch.trim().toLowerCase();
  const filteredRegistrations = registrations.filter(r=>(!registrationRoundFilter || r.round_id===registrationRoundFilter) && (!registrationQuery || (typeof r.contact==='string' && r.contact.toLowerCase().includes(registrationQuery))));
  function showStudioSubmission(id){
    if(dataLoading || loadScope.current || studioLoadError)return;
    const index=items.findIndex(item=>item.id===id);if(index<0)return;
    setSubmissionSearch('');setSubmissionStatus('');setStudioJump({kind:'studio',id,page:Math.floor(index/PAGE_SIZE)+1});
  }
  function showAdminSubmission(id){
    if(dataLoading||loadScope.current||adminLoadError||!isAdmin)return;
    const target=items.find(item=>item.id===id);if(!target)return;
    const list=target.pr_url?'pr':'queue',group=items.filter(item=>Boolean(item.pr_url)===Boolean(target.pr_url)),index=group.findIndex(item=>item.id===id);
    if(index<0)return;setAdminSearch('');setAdminJump({id,list,page:Math.floor(index/PAGE_SIZE)+1});
  }
  const uncertainPrTarget = (id,currentUrl) => { const target=prManageFence.current.target(id); if(!target)return null; const labels=adminPrUncertainTarget[lang]||adminPrUncertainTarget.en; return <> {labels[0]} <AdminPRLink url={target} label={target} lang={lang} />{target!==currentUrl && <> {labels[1]}</>}</>; };
  const reviewUncertainties = [[uncertainRejections,1],[uncertainPrCreates,2],[uncertainPrActions,3]].flatMap(([entries,kind])=>Object.keys(entries).map(id=>({id,kind,title:items.find(item=>item.id===id)?.titolo})));
  const reviewedItem = adminMessage?.itemId && items.find(item => item.id === adminMessage.itemId);
  const reviewFeedback = adminMessage && !adminMessage.rejectionUncertain && !adminMessage.createUncertain && !adminMessage.manageUncertain && <p className={`studio-message studio-message--${adminMessage.uncertain || adminMessage.rejectionUncertain ? 'info' : adminMessage.commentFailed ? 'error' : adminNoticeTone(adminMessage.key)}`} role="status">{reviewedItem && <><bdi>{reviewedItem.titolo}</bdi> · </>}{adminMessage.uncertain ? adminUncertain[lang] : adminMessage.rejectionUncertain ? <>{rejectionUncertain[lang]} {retryList}</> : am[adminMessage.key]} {adminMessage.detail} {adminMessage.commentFailed && am[11]}</p>;
  if (!client) return <div className="studio-alert" role="status">{accountText[12]}</div>;
  if (!sessionReady) return <section className="studio-panel session-loading" role="status" aria-live="polite"><span className="session-loading-indicator" aria-hidden="true" />{sessionLoading[lang]}</section>;
  if (sessionError) return <section className="studio-panel"><p className="studio-message studio-message--error" role="status">{(sessionErrorText[lang] || sessionErrorText.en)[0]}</p><button type="button" className="action-secondary" onClick={()=>window.location.reload()}>{(sessionErrorText[lang] || sessionErrorText.en)[1]}</button></section>;
  return <>
    <section className={`studio-panel account-panel${user ? ' account-panel-signed-in' : ''}${mode === 'account' ? ' account-panel-page' : ''}`}><h2>{accountText[2]}</h2>{user ? <div className="studio-account"><span>{accountText[3]} <bdi>{accountDisplayEmail(user) || (accountProfileText[lang] || accountProfileText.en).missing}</bdi></span><button className="account-signout" type="button" disabled={busy} onClick={signOut}>{accountText[4]}</button></div> : <><p>{accountText[5]}</p><button className="auth-google" type="button" disabled={busy} onClick={googleAuth}>{accountText[6]}</button><details className="auth-email"><summary>{accountText[7]}<span className="auth-email-icon" aria-hidden="true">+</span></summary><div className="studio-auth"><label>{accountText[8]}<input type="email" dir="ltr" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label><label>{accountText[9]}<input type="password" dir="ltr" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} /></label><button type="button" disabled={busy || !email || !password} onClick={()=>auth('login')}>{accountText[10]}</button><button className="auth-secondary" type="button" disabled={busy || !email || !password} onClick={()=>auth('signup')}>{accountText[11]}</button></div></details></>}{authMessage && <p className={`studio-message auth-message studio-message--${authNoticeTone(authMessage)}`} role="status">{authMessage.signOutPending ? (signOutPending[lang] || signOutPending.en) : authMessage.signOutUncertain ? (signOutUncertain[lang] || signOutUncertain.en) : <>{authMessage.key != null && accountText[authMessage.key]} {authMessage.detail || (authMessage.fallback != null ? accountText[authMessage.fallback] : '')}</>}</p>}</section>
    {mode === 'account' && user && <AccountProfileSummary user={user} lang={lang} />}
    {message && <p className="studio-message studio-message--info" role="status">{message}</p>}
    {adminMessage && !reviewedItem && reviewFeedback}
    {mode==='admin' && user && isAdmin && reviewUncertainties.length>0 && <section className="studio-panel" role="status"><p>{adminUncertainSummary[lang][0]}</p><ul>{reviewUncertainties.map(({id,kind,title})=><li key={`${kind}:${id}`}>{adminUncertainSummary[lang][kind]} — <bdi>{title ? `${title} · ${id}` : id}</bdi> <button type="button" className="action-secondary" disabled={dataLoading || !!adminLoadError || !items.some(item=>item.id===id)} onClick={()=>showAdminSubmission(id)}>{adminUncertainSummary[lang][4]}<span className="sr-only"> — <bdi>{title ? `${title} · ${id}` : id}</bdi></span></button></li>)}</ul></section>}
    {mode==='admin' && user && isAdmin && Object.keys(uncertainRejections).filter(id=>!items.some(item=>item.id===id && !item.pr_url)).map(id=><p className="studio-message studio-message--info" role="status" key={id}><bdi>{id}</bdi> · {rejectionUncertain[lang]} {retryList}</p>)}
    {mode==='admin' && user && isAdmin && Object.keys(uncertainPrCreates).filter(id=>!items.some(item=>item.id===id && !item.pr_url)).map(id=><p className="studio-message studio-message--info" role="status" key={id}><bdi>{id}</bdi> · {adminUncertain[lang]} {retryList}</p>)}
    {mode==='admin' && user && isAdmin && Object.keys(uncertainPrActions).filter(id=>!items.some(item=>item.id===id && item.pr_url)).map(id=><p className="studio-message studio-message--info" role="status" key={id}><bdi>{id}</bdi> · {adminUncertain[lang]} {uncertainPrTarget(id,null)} {retryList}</p>)}
    {mode === 'studio' && user && <><StudioProfiles key={'profile:'+user.id+':'+sessionEpoch} client={client} user={user} admin={false} lang={lang} isSessionCurrent={renderSessionGuard} getSessionRevision={()=>sessionEventRevision.current} sessionRevision={sessionEventRevision.current} onOwnProfileState={updateOwnedStudio} canAct={()=>!!renderSessionGuard?.()} signOutWarning={profileSignOutWarning} otherDraftAtRisk={()=>gameDraftAtRisk||(proposalDraftWarning.current?.userId===user.id && proposalDraftWarning.current.warn)} /><FundingProposals key={'studio:'+user.id+':'+sessionEpoch} client={client} user={user} admin={false} games={items} gamesReady={!dataLoading && !studioLoadError} gamesError={!!studioLoadError} lang={lang} draftWarning={proposalDraftWarning} canAct={game=>proposalContextReady(user.id,false,game,proposalSessionGuard)} isSessionCurrent={proposalSessionGuard} getSessionRevision={()=>sessionEventRevision.current} sessionRevision={sessionEventRevision.current} accessReady={!dataLoading && !studioLoadError} /><a className="studio-jump-link" href="#studio-submissions">{formGuidance[lang][1]} <span aria-hidden="true">↓</span></a><section className="studio-panel"><h2>{st[2]}</h2><p>{st[3]}</p><p className="form-guidance">{formGuidance[lang][0]}</p><StudioGameChecklist lang={lang} /><form onSubmit={submit} ref={studioFormRef} className="studio-form"><fieldset disabled={busy} className="studio-form-group"><legend>{formGroups[0]}</legend><p id={studioUrlHintId} className="form-guidance">{studioUrlHint[lang]}</p><div className="studio-form-group-fields">{[['studio_name',st[4],'text'],['titolo',st[5],'text'],['url',st[6],'url'],['img',st[7],'url']].map(([k,label,type])=><label key={k}><span>{label}<RequiredMark /></span><input required name={k} type={type} dir={type === 'url' ? 'ltr' : undefined} spellCheck={type === 'url' ? false : undefined} aria-invalid={studioMessage?.invalidField===k || undefined} aria-describedby={[type === 'url' ? studioUrlHintId : null, studioMessage?.invalidField===k ? studioValidationId : null].filter(Boolean).join(' ') || undefined} value={k==='studio_name'?(ownedProfile?.name||''):form[k]} readOnly={k==='studio_name'} onChange={e=>{if(k==='studio_name')return;setForm({...form,[k]:e.target.value});setStudioMessage(prev=>prev?.invalidField===k ? null : prev)}} maxLength={k==='studio_name'?100:k==='titolo'?120:2048} /></label>)}</div><p className="form-guidance" aria-live="polite">{!ownedInfo?studioProfileCopy[3]:!ownedProfile?studioProfileCopy[2]:ownedProfile.status==='suspended'?studioProfileCopy[5]:studioProfileCopy[1]} <a href="#studio-profile">{ownedProfile?studioProfileCopy[7]:studioProfileCopy[6]}</a></p></fieldset><fieldset disabled={busy} className="studio-form-group"><legend>{formGroups[1]}</legend><div className="studio-form-group-fields"><StudioCategorySearch key={`${user.id}:${sessionEpoch}:${!!studioMessage?.success}`} lang={lang} label={st[8]} showProposalLimitation value={form.categoria} onChange={value=>setForm(current=>({...current,categoria:value}))} /><label className="studio-form-wide"><span>{st[9]}<RequiredMark /></span><LimitedTextarea label={st[9]} lang={lang} required maxLength={3000} name="desc" aria-invalid={studioMessage?.invalidField==='desc' || undefined} aria-describedby={[studioDescriptionHintId,studioMessage?.invalidField==='desc' ? studioValidationId : null].filter(Boolean).join(' ')} value={form.desc} onChange={e=>{setForm({...form,desc:e.target.value});setStudioMessage(prev=>prev?.invalidField==='desc' ? null : prev)}} /><small id={studioDescriptionHintId}>{studioDescriptionLimitation[lang] || studioDescriptionLimitation.en}</small></label></div></fieldset><button disabled={busy || !!studioMessage?.uncertain || !canSubmitForStudio}>{st[10]}</button>{studioMessage && <p className={`studio-message studio-form-wide studio-message--${studioNoticeTone(studioMessage)}`} role="status" id={studioMessage.invalidField ? studioValidationId : undefined}>{studioMessage.pending ? (submissionPending[lang]||submissionPending.en).game : studioMessage.profileChanged ? studioProfileCopy[4] : studioMessage.invalidText ? studioTextError[lang] : studioMessage.invalidUrl ? studioUrlError[lang] : studioMessage.uncertain ? <>{submitUncertain[lang]} <button type="button" className="action-secondary" disabled={dataLoading} onClick={()=>void checkUncertainSubmission()}>{loadRetry[lang]}</button> <button type="button" className="action-secondary" disabled={!submitChecked || dataLoading || !!studioLoadError} onClick={()=>{if (actionIsCurrent() && actionGate.current?.isAvailable() && !loadScope.current && !studioLoadError && submissionFence.current.unlock()) {setStudioMessage(null);setSubmitChecked(false)}}}>{submitUnlock[lang]}</button></> : st[19]}</p>}</form></section><section className="studio-panel" id="studio-submissions"><h2>{st[11]}</h2><label>{submissionFilter[lang][0]}<input type="search" maxLength={120} value={submissionSearch} onChange={e=>{setStudioJump(null);setSubmissionSearch(e.target.value)}} /></label><label>{submissionFilter[lang][1]}<select value={submissionStatus} onChange={e=>{setStudioJump(null);setSubmissionStatus(e.target.value)}}><option value="">{submissionFilter[lang][2]}</option>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>{reconcileWarnings.map(w=><div className="studio-message studio-message--info" role="status" key={w.id}><p><bdi>{w.title} · {w.id}</bdi> — {reconcileUncertain[lang]}</p><button type="button" className="action-secondary" disabled={dataLoading || !!studioLoadError || !items.some(item=>item.id===w.id)} onClick={()=>showStudioSubmission(w.id)}>{adminUncertainSummary[lang][4]}<span className="sr-only"> — <bdi>{w.title} · {w.id}</bdi></span></button> {retryList} <button type="button" className="action-secondary" disabled={!w.checked || dataLoading || !!studioLoadError} onClick={()=>{if(!loadScope.current&&!studioLoadError&&reconcileFences.current.get(w.id)?.checked)updateReconcileFences(map=>{map.delete(w.id);return map})}}>{rejectionUnlock[lang]}</button></div>)}{publicationWarnings.map(w=><div className="studio-message studio-message--info" role="status" key={w.id}><p><bdi>{w.title} · {w.id}</bdi> — {publicationUncertain[lang]}</p><button type="button" className="action-secondary" disabled={dataLoading || !!studioLoadError || !items.some(item=>item.id===w.id)} onClick={()=>showStudioSubmission(w.id)}>{adminUncertainSummary[lang][4]}<span className="sr-only"> — <bdi>{w.title} · {w.id}</bdi></span></button> {retryList} <button type="button" className="action-secondary" disabled={!w.checked || dataLoading || !!studioLoadError || !!observationError} onClick={()=>{if(!loadScope.current&&!studioLoadError&&!observationError&&publicationFences.current.get(w.id)?.checked)updatePublicationFences(map=>{map.delete(w.id);return map})}}>{rejectionUnlock[lang]}</button></div>)}{reconcileRefreshWarnings.map(w=><div className="studio-message studio-message--info" role="status" key={w.id}><p><bdi>{w.title ? `${w.title} · ${w.id}` : w.id}</bdi> — {reconcileRefreshNotice[lang]} {reconcileExpected[lang]} <bdi>{Object.hasOwn(statusLabels,w.status) ? statusLabels[w.status] : w.status}</bdi></p><button type="button" className="action-secondary" disabled={dataLoading || !!studioLoadError || !items.some(item=>item.id===w.id)} onClick={()=>showStudioSubmission(w.id)}>{adminUncertainSummary[lang][4]}<span className="sr-only"> — <bdi>{w.title ? `${w.title} · ${w.id}` : w.id}</bdi></span></button> {retryList}</div>)}{!dataLoading && observationError && <p className="studio-message studio-message--error" role="status">{observationErrorTranslations[lang]} {observationError==='__timeout__' && loadDetail(observationError)} {retryList}</p>}{studioLoadError && <p className="studio-message studio-message--error" role="status">{st[31]} {loadDetail(studioLoadError)} {items.length>0 && submissionStale[lang]} {retryList}</p>}{dataLoading && !items.length && !studioLoadError && <ListLoading lang={lang} />}{(!studioLoadError || items.length > 0) && (!dataLoading || items.length > 0) && (filteredSubmissions.length>0 || (!studioLoadError && !dataLoading)) && <PaginatedList key={JSON.stringify([submissionSearch,submissionStatus])} jump={studioJump} onJumpDone={()=>setStudioJump(null)} items={filteredSubmissions} empty={submissionQuery || submissionStatus ? submissionFilter[lang][3] : st[12]} label="hồ sơ" studioText={st}>{i=><article className="studio-card studio-submission" key={i.id} data-studio-submission={i.id} tabIndex={-1}><div className="studio-submission-heading"><h3><bdi>{i.titolo}</bdi> · <bdi>{i.studio_name}</bdi></h3><p>{st[14]} <StatusLabel status={i.status}>{Object.hasOwn(statusLabels,i.status) ? statusLabels[i.status] : i.status}</StatusLabel></p></div><p dir="auto">{i.desc}</p><SubmissionProfileLink item={i} lang={lang} />{itemActionOutdated[i.id] && <p className="studio-message studio-message--info" role="status">{actionOutdated[lang]}</p>}<p>{st[13]} {categoryLabel(i.categoria)}</p><p className="studio-submission-links"><SubmissionLink url={i.url} label={st[15]} title={i.titolo} lang={lang} /><SubmissionLink url={i.img} label={st[16]} title={i.titolo} lang={lang} /></p>{i.rejection_reason && <div className="review-reason"><strong>{st[17]}</strong><p dir="auto">{i.rejection_reason}</p></div>}{['pr_open','pr_closed','pr_merged'].includes(i.status) && <div className="reconciliation-check"><button className="action-secondary" type="button" disabled={dataLoading || !!studioLoadError || itemActionsBusy[i.id] || reconciliations[i.id]==='checking' || reconcileFences.current.has(i.id)} onClick={()=>reconcileSubmission(i)}>{reconcileTranslations[lang][0]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button>{(itemActionsBusy[i.id]==='reconcile' || reconciliations[i.id]) && <p role="status">{reconcileTranslations[lang][itemActionsBusy[i.id]==='reconcile' || reconciliations[i.id]==='checking' ? 1 : reconciliations[i.id]==='success' ? 2 : 3]}</p>}</div>}{i.status==='pr_merged' && <div className="publication-check"><button className="action-secondary" type="button" disabled={dataLoading || !!studioLoadError || itemActionsBusy[i.id] || publication[i.id]?.state==='checking' || publicationFences.current.has(i.id) || reconcileFences.current.has(i.id)} onClick={()=>checkPublication(i)}>{publicationTranslations[lang][0]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button>{(itemActionsBusy[i.id]==='publication' || publication[i.id]) && <p role="status">{itemActionsBusy[i.id]==='publication' || publication[i.id]?.state==='checking' ? publicationTranslations[lang][1] : publication[i.id].state==='verified' ? <>{publicationTranslations[lang][2]} <time dateTime={publication[i.id].checkedAt}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(publication[i.id].checkedAt))}</time></> : publication[i.id].state==='pending' ? <>{publicationTranslations[lang][3]} {publicationTranslations[lang][5]} <time dateTime={publication[i.id].checkedAt}>{new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(publication[i.id].checkedAt))}</time></> : publicationTranslations[lang][4]}</p>}</div>}<details className="submission-history"><summary>{historyTranslations[lang][0]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span><span aria-hidden="true">+</span></summary>{dataLoading ? <ListLoading lang={lang} /> : historyError ? <p role="status">{historyTranslations[lang][4]} {loadDetail(historyError)} {retryList}</p> : history.some(event=>event.submission_id===i.id) ? <ol>{history.filter(event=>event.submission_id===i.id).map(event=><li key={event.id}><time dateTime={event.created_at}>{Number.isNaN(Date.parse(event.created_at)) ? '' : new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(event.created_at))}</time><strong>{event.event_type==='snapshot' ? historyTranslations[lang][1] : event.event_type==='approval_note' ? historyTranslations[lang][2] : (Object.hasOwn(statusLabels,event.status) ? statusLabels[event.status] : event.status)}</strong>{event.event_type==='snapshot' && <span>{(Object.hasOwn(statusLabels,event.status) ? statusLabels[event.status] : event.status)}</span>}{event.note && <p dir="auto">{event.note}</p>}</li>)}</ol> : <p>{historyTranslations[lang][3]}</p>}</details></article>}</PaginatedList>}</section></>}
    {(mode === 'admin') && user && (isAdmin || retainedAdminProfile.current) && <div hidden={adminAccess!=='allowed' || !isAdmin}><StudioProfiles key={'admin-profile:'+user.id+':'+sessionEpoch} client={client} user={user} admin={true} lang={lang} isSessionCurrent={renderSessionGuard} getSessionRevision={()=>sessionEventRevision.current} sessionRevision={sessionEventRevision.current} accessReady={isAdmin && adminAccess==='allowed' && !dataLoading} canAct={()=>proposalContextReady(user.id,true,null,renderSessionGuard)} /></div>}
    {(mode === 'admin') && user && (isAdmin || retainedAdminProfile.current) && <div hidden={adminAccess!=='allowed' || !isAdmin}><FundingProposals key={'admin:'+user.id+':'+sessionEpoch} client={client} user={user} admin={true} games={[]} lang={lang} canAct={()=>proposalContextReady(user.id,true,null,renderSessionGuard)} isSessionCurrent={renderSessionGuard} getSessionRevision={()=>sessionEventRevision.current} sessionRevision={sessionEventRevision.current} accessReady={isAdmin && adminAccess==='allowed' && !dataLoading} /></div>}
    {mode === 'admin' && user && (adminAccess === 'checking' ? <section className="studio-panel session-loading" role="status"><span className="session-loading-indicator" aria-hidden="true" />{adminAccessTranslations[lang][0]}</section> : adminAccess === 'error' ? <div className="studio-message studio-message--error" role="status">{adminAccessTranslations[lang][1]} {adminAccessTimeout && retryList}</div> : isAdmin ? <><section className="studio-panel"><h2>{at[2]}</h2><p>{at[3]}</p><p className="form-guidance">{studioDescriptionLimitation[lang] || studioDescriptionLimitation.en}</p><label>{adminSubmissionSearch[lang][0]}<input type="search" maxLength={120} value={adminSearch} onChange={e=>{setAdminJump(null);setAdminSearch(e.target.value)}} /></label>{reviewedItem && !reviewedItem.pr_url && reviewFeedback}{adminLoadError && <p className="studio-message studio-message--error" role="status">{am[0]} {loadDetail(adminLoadError)} {items.length>0 && adminSubmissionStale[lang]} {retryList}</p>}{dataLoading && !items.some(i=>!i.pr_url) && !adminLoadError && <ListLoading lang={lang} />}{(!adminLoadError || items.some(i=>!i.pr_url)) && (!dataLoading || items.some(i=>!i.pr_url)) && (adminQueueItems.length>0 || (!adminLoadError && !dataLoading)) && <PaginatedList key={'queue:'+adminSearch} jump={adminJump?.list==='queue'?adminJump:null} onJumpDone={()=>setAdminJump(null)} items={adminQueueItems} empty={adminQuery ? adminSubmissionSearch[lang][1] : at[4]} label="hàng chờ" studioText={st} paginationLabel={at[24]}>{i=><article className="studio-card" key={i.id} data-admin-submission={i.id} tabIndex={-1}><div className="studio-submission-heading"><h3><bdi>{i.titolo}</bdi> · <bdi>{i.studio_name}</bdi></h3><p>{st[14]} <StatusLabel status={i.status}>{Object.hasOwn(statusLabels,i.status) ? statusLabels[i.status] : i.status}</StatusLabel></p></div><p dir="auto">{i.desc}</p><SubmissionProfileLink item={i} lang={lang} />{Object.hasOwn(uncertainPrCreates,i.id) && <p className="studio-message studio-message--info" role="status">{adminUncertain[lang]} {retryList} <button type="button" className="action-secondary" disabled={!uncertainPrCreates[i.id] || dataLoading || !!adminLoadError} onClick={()=>{if(actionIsCurrent()&&actionGate.current?.isAvailable()&&!loadScope.current&&!adminLoadError&&prCreateFence.current.checked(i.id)){prCreateFence.current.remove(i.id);setUncertainPrCreates(prev=>{const next={...prev};delete next[i.id];return next})}}}>{rejectionUnlock[lang]}</button></p>}{Object.hasOwn(uncertainRejections,i.id) && <p className="studio-message studio-message--info" role="status">{rejectionUncertain[lang]} {retryList} {i.status==='pending' && <button type="button" className="action-secondary" disabled={!uncertainRejections[i.id] || dataLoading || !!adminLoadError} onClick={()=>{if(actionIsCurrent()&&actionGate.current?.isAvailable()&&!loadScope.current&&!adminLoadError&&rejectionFence.current.checked(i.id)){rejectionFence.current.remove(i.id);setUncertainRejections(prev=>{const next={...prev};delete next[i.id];return next})}}}>{rejectionUnlock[lang]}</button>}</p>}<p>{st[13]} {categoryLabel(i.categoria)}</p><p className="studio-submission-links"><SubmissionLink url={i.url} label={st[15]} title={i.titolo} lang={lang} /><SubmissionLink url={i.img} label={st[16]} title={i.titolo} lang={lang} /></p>{i.status==='pending' && <><div className="studio-actions"><button disabled={busy || dataLoading || !!adminLoadError || Object.hasOwn(uncertainRejections,i.id) || Object.hasOwn(uncertainPrCreates,i.id)} type="button" onClick={()=>createPR(i.id)}>{at[7]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button></div><details className="review-rejection"><summary>{at[6]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span><span className="review-rejection-icon" aria-hidden="true">+</span></summary><div className="review-rejection-fields"><label>{at[5]}<LimitedTextarea label={i.pr_url ? at[16] : at[5]} lang={lang} maxLength={1000} value={reasons[i.id] || ''} onChange={e=>setReasons({...reasons,[i.id]:e.target.value})} /></label><button className="action-destructive" disabled={busy || dataLoading || !!adminLoadError || Object.hasOwn(uncertainRejections,i.id) || Object.hasOwn(uncertainPrCreates,i.id) || !(reasons[i.id] || '').trim()} type="button" onClick={()=>reject(i.id)}>{at[6]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button></div></details></>}{i.status==='pr_creating' && <button disabled={busy || dataLoading || !!adminLoadError || Object.hasOwn(uncertainRejections,i.id) || Object.hasOwn(uncertainPrCreates,i.id)} type="button" onClick={()=>createPR(i.id)}>{at[8]}</button>}{i.pr_url && <p><AdminPRLink url={i.pr_url} label={`${prLabel(i.pr_url)} ↗`} lang={lang} /></p>}{i.rejection_reason && <div className="review-reason"><strong>{st[17]}</strong><p dir="auto">{i.rejection_reason}</p></div>}</article>}</PaginatedList>}</section><section className="studio-panel"><h2>{at[9]}</h2><p>{at[10]}</p><p className="form-guidance">{studioDescriptionLimitation[lang] || studioDescriptionLimitation.en}</p>{reviewedItem?.pr_url && reviewFeedback}{dataLoading && !items.some(i=>i.pr_url) && !adminLoadError && <ListLoading lang={lang} />}{(!adminLoadError || items.some(i=>i.pr_url)) && (!dataLoading || items.some(i=>i.pr_url)) && (adminPrItems.length>0 || (!adminLoadError && !dataLoading)) && <PaginatedList key={'pr:'+adminSearch} jump={adminJump?.list==='pr'?adminJump:null} onJumpDone={()=>setAdminJump(null)} items={adminPrItems} empty={adminQuery ? adminSubmissionSearch[lang][2] : at[11]} label="PR" studioText={st} paginationLabel={at[25]}>{i=><article className="studio-card" key={i.id} data-admin-submission={i.id} tabIndex={-1}><div className="studio-submission-heading"><h3><bdi>{i.titolo}</bdi> · <bdi>{i.studio_name}</bdi></h3><p>{st[14]} <StatusLabel status={i.status}>{Object.hasOwn(statusLabels,i.status) ? statusLabels[i.status] : i.status}</StatusLabel></p></div><p dir="auto">{i.desc}</p><SubmissionProfileLink item={i} lang={lang} /><p>{st[13]} {categoryLabel(i.categoria)}</p><p className="studio-submission-links"><SubmissionLink url={i.url} label={st[15]} title={i.titolo} lang={lang} /><SubmissionLink url={i.img} label={st[16]} title={i.titolo} lang={lang} /></p>{Object.hasOwn(uncertainPrActions,i.id) && <p className="studio-message studio-message--info" role="status">{adminUncertain[lang]} {uncertainPrTarget(i.id,i.pr_url)} <button type="button" className="action-secondary" disabled={!uncertainPrActions[i.id] || dataLoading || !!adminLoadError} onClick={()=>{if(actionIsCurrent()&&actionGate.current?.isAvailable()&&!loadScope.current&&!adminLoadError&&prManageFence.current.checked(i.id)&&prManageFence.current.matchesTarget(i.id,i.pr_url)){prManageFence.current.remove(i.id);setUncertainPrActions(prev=>{const next={...prev};delete next[i.id];return next})}}}>{rejectionUnlock[lang]}</button></p>}<p className="studio-pr-link"><AdminPRLink url={i.pr_url} label={`${prLabel(i.pr_url)} ${at[12]}`} lang={lang} /></p>{i.rejection_reason && <div className="review-reason"><strong>{st[17]}</strong><p dir="auto">{i.rejection_reason}</p></div>}<div className="studio-actions"><button className="action-secondary" type="button" disabled={busy || dataLoading || !!adminLoadError || !isCanonicalPRUrl(i.pr_url) || !prManageFence.current.matchesTarget(i.id,i.pr_url)} onClick={()=>managePR(i,'sync')}>{at[13]}</button></div>{i.status==='pr_open' && <><p>{reviewedHead(prHeads,i) ? `${at[14]} ${reviewedHead(prHeads,i)}` : at[15]}</p><p>{at[18]}</p><label>{at[17]}<LimitedTextarea label={at[17]} lang={lang} maxLength={1000} value={approvalNotes[i.id] || ''} onChange={e=>setApprovalNotes({...approvalNotes,[i.id]:e.target.value})} /></label><div className="studio-actions"><button type="button" disabled={busy || dataLoading || !!adminLoadError || Object.hasOwn(uncertainPrActions,i.id) || !reviewedHead(prHeads,i)} onClick={()=>managePR(i,'merge')}>{at[20]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button></div><details className="review-rejection"><summary>{at[19]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span><span className="review-rejection-icon" aria-hidden="true">+</span></summary><div className="review-rejection-fields"><label>{at[16]}<LimitedTextarea label={i.pr_url ? at[16] : at[5]} lang={lang} maxLength={1000} value={reasons[i.id] || ''} onChange={e=>setReasons({...reasons,[i.id]:e.target.value})} /></label><button className="action-destructive" type="button" disabled={busy || dataLoading || !!adminLoadError || Object.hasOwn(uncertainPrActions,i.id) || !isCanonicalPRUrl(i.pr_url) || !(reasons[i.id] || '').trim()} onClick={()=>managePR(i,'close')}>{at[19]}<span className="sr-only"> — <bdi>{i.titolo}</bdi></span></button></div></details></>}</article>}</PaginatedList>}</section></> : <div className="studio-alert">{at[21]}</div>)}
    {mode === 'funding' && <><section className="studio-panel"><h2 tabIndex={-1} ref={fundingRoundsHeadingRef}>{ft[2]}</h2><p>{ft[3]}</p><button type="button" className="action-secondary" disabled={busy || dataLoading} onClick={()=>{void load(user)}}>{fundingRoundRefresh[lang][0]}</button><label>{fundingRoundSearch[lang][0]}<input type="search" maxLength={120} value={roundSearch} onChange={e=>setRoundSearch(e.target.value)} /></label>{user && Object.entries(fundingInterestMessages).filter(([,notice])=>notice.uncertain).map(([id,notice])=><p className="studio-message studio-message--info" role="status" key={id}><bdi>{notice.title} · {notice.version} · {id}</bdi> — {interestUncertainFeedback(id)}</p>)}{isAdmin && roundCreateWarnings.map(w=><p className="studio-message studio-message--info" role="status" key={w.key}><bdi>{w.title} · {w.version}</bdi> — {fundingRoundCreateRefresh[lang]} {retryList}</p>)}{isAdmin && closeWarnings.map(w=><p className="studio-message studio-message--info" role="status" key={w.id}><bdi>{w.title} · {w.version} · {w.id}</bdi> — {w.confirmed ? fundingCloseConfirmedRefresh[lang] : fundingCloseUncertain[lang]} {retryList} {!w.confirmed && <button type="button" className="action-secondary" disabled={!w.checked || busy || dataLoading || !!fundingRoundError} onClick={()=>{if(isAdmin && !busy && actionGate.current?.isAvailable() && roundSnapshot.current.isAdmin() && roundSnapshot.current.isOpen(w.id) && !loadScope.current && !fundingRoundError && closeFences.current.get(w.id)?.checked && !closeFences.current.get(w.id)?.confirmed)updateCloseFences(map=>{map.delete(w.id);return map})}}>{rejectionUnlock[lang]}</button>}</p>)}<div role="status" aria-live="polite">{discardedInterestId && <p className="studio-message studio-message--info">{fundingInterestDiscarded[lang]} <bdi>{discardedInterestId}</bdi></p>}</div>{recoverableInterestIds.length>0 && <details className="studio-panel funding-interest-recovery"><summary>{fundingInterestRecovery[lang][0]}</summary><p>{fundingInterestRecovery[lang][1]}</p>{recoverableInterestIds.map(id=>{const related=items.find(item=>item.id===id);return <article className="studio-card" key={id}><h3><bdi>{related ? `${related.game_title} · ${related.version}` : ft[24]}</bdi> · <bdi>{id}</bdi></h3><div className="studio-form"><label>{ft[8]}<input readOnly dir="ltr" value={contacts[id] || ''} /></label><label>{ft[10]}<textarea readOnly dir="auto" rows={4} value={interest[id] || ''} /></label><button type="button" className="action-secondary" disabled={busy} onClick={e=>discardInterestDraft(id,e.currentTarget)}>{fundingInterestDiscard[lang][0]}<span className="sr-only"> — <bdi>{related ? `${related.game_title} · ${related.version}` : ft[24]}</bdi> · <bdi>{id}</bdi></span></button></div></article>})}</details>}{fundingRoundError && <p className="studio-message studio-message--error" role="status">{ft[fundingRoundError.key]} {loadDetail(fundingRoundError.detail)} {items.length > 0 && fundingRoundRefresh[lang][1]} {fundingRoundError.detail==='__timeout__' && retryList}</p>}{dataLoading && <ListLoading lang={lang} />}{(!fundingRoundError || items.length > 0) && (!dataLoading || items.length > 0) && (filteredRounds.length>0 || (!fundingRoundError && !dataLoading)) && <PaginatedList key={roundSearch} items={filteredRounds} empty={roundQuery ? fundingRoundSearch[lang][1] : ft[4]} label="đợt gọi vốn" studioText={st} paginationLabel={ft[32]}>{i=><article className="studio-card funding-round" key={i.id}><div className="studio-submission-heading"><h3><bdi>{i.game_title}</bdi> · <bdi>{i.version}</bdi></h3><StatusLabel status={i.status}>{i.status === 'open' ? ft[5] : i.status === 'draft' ? ft[6] : ft[7]}</StatusLabel></div><p>Studio: <bdi>{i.studio_name}</bdi></p><p>{i.description}</p>{isAdmin && i.status==='open' && <button type="button" className="action-secondary" disabled={busy || dataLoading || !!fundingRoundError || closeFences.current.has(i.id)} onClick={()=>closeFundingRound(i)}>{fundingClose[lang][0]}<span className="sr-only"> — <bdi>{i.game_title} · {i.version}</bdi></span></button>}{isAdmin && fundingCloseMessages[i.id] && <p className="studio-message studio-message--info" role="status">{fundingClose[lang][fundingCloseMessages[i.id]==='done'?2:3]} {fundingCloseMessages[i.id]==='unknown' && retryList}</p>}{i.status==='open' && (user ? <details className="funding-interest"><summary>{ft[11]}<span className="sr-only"> — <bdi>{i.game_title} · {i.version}</bdi></span><span className="funding-interest-icon" aria-hidden="true">+</span></summary><div className="funding-interest-fields"><label>{ft[8]}<input type="email" dir="ltr" autoComplete="email" required maxLength={254} value={contacts[i.id] || ''} onChange={e=>{setContacts({...contacts,[i.id]:e.target.value});clearInterestSuccess(i.id)}} /></label><p>{ft[9]}</p><label>{ft[10]}<LimitedTextarea label={ft[10]} lang={lang} maxLength={1000} value={interest[i.id] || ''} onChange={e=>{setInterest({...interest,[i.id]:e.target.value});clearInterestSuccess(i.id)}} /></label><button disabled={busy || dataLoading || !!fundingRoundError || closeFences.current.has(i.id) || Object.hasOwn(confirmedInterest,i.id) || observedInterestIds.current.has(i.id) || !!fundingInterestMessages[i.id]?.uncertain || interestChecks[i.id]==='checking' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacts[i.id] || '')} type="button" onClick={()=>register(i.id)}>{ft[11]}<span className="sr-only"> — <bdi>{i.game_title} · {i.version}</bdi></span></button>{!fundingInterestMessages[i.id]?.uncertain && <div className="interest-self-check"><button type="button" className="action-secondary" disabled={busy || dataLoading || !roundSnapshot.current.ready() || interestChecks[i.id]==='checking'} onClick={()=>checkOwnInterest(i.id)}>{fundingSelfCheck[lang][0]}<span className="sr-only"> — <bdi>{i.game_title} · {i.version}</bdi></span></button>{interestChecks[i.id] && <p role="status">{interestChecks[i.id]==='absent' ? (fundingInterestAbsent[lang] || fundingInterestAbsent.en) : fundingSelfCheck[lang][interestChecks[i.id]==='checking' ? 1 : interestChecks[i.id]==='found' ? 2 : 4]}</p>}{observedInterestIds.current.has(i.id) && interestChecks[i.id]!=='found' && <p role="status">{fundingInterestPreviouslyFound[lang] || fundingInterestPreviouslyFound.en}</p>}</div>}{Object.hasOwn(confirmedInterest,i.id) && <p className="studio-message studio-message--info" role="status">{fundingInterestConfirmed[lang] || fundingInterestConfirmed.en}</p>}{fundingInterestMessages[i.id] && !fundingInterestMessages[i.id].uncertain && (fundingInterestMessages[i.id].key!==31 || (confirmedInterest[i.id]?.contact===(contacts[i.id]||'') && confirmedInterest[i.id]?.message===(interest[i.id]||''))) && <p className={`studio-message studio-message--${fundingInterestMessages[i.id].pending ? 'info' : fundingNoticeTone(fundingInterestMessages[i.id].key)}`} role="status">{fundingInterestMessages[i.id].pending ? (fundingInterestPending[lang] || fundingInterestPending.en) : ft[fundingInterestMessages[i.id].key]}</p>}</div></details> : <p>{ft[12]}</p>)}{i.status!=='open' && fundingInterestMessages[i.id] && !fundingInterestMessages[i.id].uncertain && (fundingInterestMessages[i.id].key!==31 || (confirmedInterest[i.id]?.contact===(contacts[i.id]||'') && confirmedInterest[i.id]?.message===(interest[i.id]||''))) && <p className={`studio-message studio-message--${fundingInterestMessages[i.id].pending ? 'info' : fundingNoticeTone(fundingInterestMessages[i.id].key)}`} role="status">{fundingInterestMessages[i.id].pending ? (fundingInterestPending[lang] || fundingInterestPending.en) : ft[fundingInterestMessages[i.id].key]}</p>}</article>}</PaginatedList>}</section>{isAdmin && <section className="studio-panel"><h2>{ft[13]}</h2><p className="form-guidance">{formGuidance[lang][0]}</p><form className="studio-form" onSubmit={addRound}><fieldset disabled={busy} className="studio-form-group"><legend>{formGroups[0]}</legend><div className="studio-form-group-fields">{[['studio_name',ft[14]],['game_title',ft[15]],['version',ft[16]]].map(([k,label])=><label key={k}><span>{label}<RequiredMark /></span><input required maxLength={120} value={round[k]} onChange={e=>setRound({...round,[k]:e.target.value})} /></label>)}</div></fieldset><fieldset disabled={busy} className="studio-form-group"><legend>{fundingFormGroups[lang]}</legend><div className="studio-form-group-fields"><label className="studio-form-wide"><span>{ft[17]}<RequiredMark /></span><LimitedTextarea label={ft[17]} lang={lang} required maxLength={3000} value={round.description} onChange={e=>setRound({...round,description:e.target.value})} /></label><label>{ft[18]}<select value={round.status} onChange={e=>setRound({...round,status:e.target.value})}><option value="draft">{ft[19]}</option><option value="open">{ft[20]}</option><option value="closed">{ft[21]}</option></select></label></div></fieldset><button disabled={busy || dataLoading || !!fundingRoundError || roundUncertain || roundCreateFence.current.blocks(round)}>{ft[22]}</button>{fundingRoundMessage && <p className={`studio-message studio-form-wide studio-message--${fundingRoundMessage.uncertain || fundingRoundMessage.pending ? 'info' : fundingNoticeTone(fundingRoundMessage.key)}`} role="status">{fundingRoundMessage.pending ? (fundingRoundPending[lang] || fundingRoundPending.en) : fundingRoundMessage.uncertain ? <>{fundingUncertain[lang][0]} {retryList} <button type="button" className="action-secondary" disabled={!roundChecked || busy || dataLoading || !!fundingRoundError} onClick={()=>{if(roundChecked && roundCheckedRef.current && roundUncertainRef.current && actionGate.current?.isAvailable() && roundSnapshot.current.isAdmin() && !loadScope.current && !fundingRoundError && isAdmin){roundCheckedRef.current=false;roundUncertainRef.current=false;setRoundUncertain(false);setRoundChecked(false);setFundingRoundMessage(null)}}}>{submitUnlock[lang]}</button></> : ft[fundingRoundMessage.key]}</p>}</form></section>}{isAdmin && <section className="studio-panel"><h2>{ft[11]}</h2><button type="button" className="action-secondary" disabled={busy || dataLoading} onClick={()=>{void load(user)}}>{fundingRegistrationRefresh[lang][0]}</button><label>{fundingRegistrationFilter[lang][0]}<select value={registrationRoundFilter} onChange={e=>setRegistrationRoundFilter(e.target.value)}><option value="">{fundingRegistrationFilter[lang][1]}</option>{registrationRoundIds.map(id=>{const round=registrationRoundsReady && items.find(item=>item.id===id);return <option key={id} value={id}>{round ? `${round.game_title} · ${round.version}` : ft[24]} — {id}</option>})}</select></label><label>{fundingRegistrationSearch[lang][0]}<input type="search" dir="ltr" autoComplete="off" maxLength={254} value={registrationSearch} onChange={e=>setRegistrationSearch(e.target.value)} /></label>{!dataLoading && fundingRegistrationError && <p className="studio-message studio-message--error" role="status">{ft[fundingRegistrationError.key]} {loadDetail(fundingRegistrationError.detail)} {registrations.length > 0 && fundingRegistrationRefresh[lang][1]} {fundingRegistrationError.detail==='__timeout__' && retryList}</p>}{dataLoading && <ListLoading lang={lang} />}{(!fundingRegistrationError || registrations.length > 0) && (!dataLoading || registrations.length > 0) && (filteredRegistrations.length>0 || (!fundingRegistrationError && !dataLoading)) && <PaginatedList items={filteredRegistrations} key={JSON.stringify([registrationRoundFilter,registrationSearch])} empty={registrationRoundFilter || registrationQuery ? fundingRegistrationSearch[lang][1] : ft[23]} label="đăng ký quan tâm" studioText={st} paginationLabel={ft[33]}>{r=>{const relatedRound = registrationRoundsReady && items.find(i=>i.id===r.round_id), registeredAt=formatFundingRegistrationDate(r.created_at,lang); return <article className="studio-card funding-registration" key={r.id}><h3><bdi>{relatedRound?.game_title || ft[24]}</bdi>{relatedRound?.version && <> · <bdi>{relatedRound.version}</bdi></>}{!relatedRound && <> · <bdi>{r.round_id}</bdi></>}</h3><dl><dt>{ft[25]}</dt><dd><bdi>{r.contact}</bdi></dd></dl>{registeredAt && <p>{fundingRegistrationDate[lang]}: <time dateTime={r.created_at}>{registeredAt}</time></p>}{r.message && <p className="funding-registration-message" dir="auto">{r.message}</p>}</article>;}}</PaginatedList>}</section>}</>}
  </>;
}
