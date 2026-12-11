'use client';
import {accountDisplayName,accountDisplayEmail,accountCreatedAt} from '../../lib/account-profile-display';

import text from '../../data/account-profile-summary.json';

export default function AccountProfileSummary({user,lang}) {
 const t=text[lang] || text.en, name=accountDisplayName(user), email=accountDisplayEmail(user), created=accountCreatedAt(user,lang);
 return <>
  <section className="studio-panel" aria-labelledby="account-personal-heading">
   <h2 id="account-personal-heading">{t.title}</h2>
   <dl className="account-profile-summary"><div><dt>{t.name}</dt><dd><bdi>{name || t.missing}</bdi></dd></div><div><dt>{t.email}</dt><dd><bdi>{email || t.missing}</bdi></dd></div><div><dt>{t.created}</dt><dd>{created ? <time dateTime={created.dateTime}>{created.display} <bdi dir="ltr">UTC</bdi></time> : t.missing}</dd></div></dl>
   <p>{t.hint}</p>
  </section>
  <section className="studio-panel" aria-labelledby="account-studio-heading"><h2 id="account-studio-heading">{t.studioTitle}</h2><p>{t.studioHint}</p><a className="studio-jump-link" href="/studio/">{t.studioLink}</a></section>
  <section className="studio-panel" aria-labelledby="account-notifications-heading"><h2 id="account-notifications-heading">{t.notifications}</h2><p role="status">{t.unavailable}</p></section>
 </>;
}
