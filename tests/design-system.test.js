const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('shared visual tokens and keyboard states are available across pages', () => {
  const css = fs.readFileSync('app/globals.css', 'utf8');
  for (const token of ['--surface-page', '--surface-raised', '--ink', '--ink-muted', '--accent', '--focus']) {
    assert.ok(css.includes(`${token}:`), `Missing ${token}`);
  }
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.catalog-page \.game-card:focus-visible img\s*\{\s*transition:\s*none/);
});

test('document and form styles use shared design tokens', () => {
  for (const path of ['app/about/about.css', 'app/whitepaper/whitepaper.css', 'app/components/studio.css']) {
    const css = fs.readFileSync(path, 'utf8');
    assert.match(css, /var\(--surface-raised\)/, path);
    assert.match(css, /var\(--accent\)/, path);
  }
});

test('empty catalog state is translated for every supported language', () => {
  const messages = require('../data/catalog-empty-translations.json');
  const languages = Object.keys(require('../data/translations.json'));
  assert.deepEqual(Object.keys(messages).sort(), languages.sort());
  for (const lang of languages) assert.ok(messages[lang].trim(), lang);
});

test('menu page redesign keeps document landmarks and navigation', () => {
  const about = fs.readFileSync('app/about/about-content.js', 'utf8');
  const whitepaper = fs.readFileSync('app/whitepaper/whitepaper-content.js', 'utf8');
  assert.match(about, /href="#co-hoi"/);
  assert.match(about, /href="#de-an"/);
  assert.match(whitepaper, /<h1>\{w\[0\]\}<\/h1>/);
  assert.match(whitepaper, /id="tong-quan"/);
  assert.match(whitepaper, /id="tai-lieu"/);
});

test('forms retain both authentication methods and wider description fields', () => {
  const source = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(source, /className="auth-google"[^>]*onClick=\{googleAuth\}/);
  assert.match(source, /auth\('login'\)/);
  assert.match(source, /auth\('signup'\)/);
  assert.match(source, /className="studio-form-wide"><span>\{st\[9\]\}/);
  assert.match(source, /className="studio-form-wide"><span>\{ft\[17\]\}/);
});

test('menu documents support compact wide-screen and reachable document navigation', () => {
  const about = fs.readFileSync('app/about/about.css', 'utf8');
  const whitepaper = fs.readFileSync('app/whitepaper/whitepaper.css', 'utf8');
  assert.match(about, /\.philosophy-stack, \.logic-stack\s*\{\s*display:\s*grid/);
  assert.match(whitepaper, /\.wp-sidebar\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/);
});

test('document navigation exposes reading position and task heroes avoid untranslated labels', () => {
  const paper = fs.readFileSync('app/whitepaper/whitepaper-content.js', 'utf8');
  assert.match(paper, /aria-current=\{activeSection === id \? 'location' : undefined\}/);
  assert.match(paper, /removeEventListener\('scroll', schedule\)/);
  for (const name of ['studio', 'funding', 'admin', 'account']) {
    const hero = fs.readFileSync(`app/components/${name}-hero.js`, 'utf8');
    assert.doesNotMatch(hero, /GAME9K ·/);
    assert.match(hero, /<h1>\{t\[0\]\}<\/h1>/);
  }
});

test('White Paper contents use a native disclosure that adapts to phone widths', () => {
  const paper = fs.readFileSync('app/whitepaper/whitepaper-content.js', 'utf8');
  assert.match(paper, /<details ref=\{contentsRef\} open><summary>/);
  assert.match(paper, /matchMedia\('\(max-width: 600px\)'\)/);
  assert.match(paper, /removeEventListener\('change', setLayout\)/);
});

test('signed-in task pages retain their account controls in a compact panel', () => {
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  const css = fs.readFileSync('app/components/studio.css', 'utf8');
  assert.match(client, /account-panel-signed-in/);
  assert.match(client, /className="account-signout" type="button" onClick=\{\(\) => client\.auth\.signOut\(\)\}/);
  assert.match(css, /\.account-panel-signed-in:not\(\.account-panel-page\)/);
});

test('session loading feedback is localized and does not replace the unconfigured state', () => {
  const messages = require('../data/session-loading-translations.json');
  const languages = Object.keys(require('../data/translations.json'));
  assert.deepEqual(Object.keys(messages).sort(), languages.sort());
  for (const lang of languages) assert.ok(messages[lang].trim(), lang);
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.ok(client.indexOf('if (!client) return') < client.indexOf('if (!sessionReady) return'));
  assert.match(client, /sessionLoading\[lang\]/);
});

test('task page forms isolate left-to-right identifiers in right-to-left languages', () => {
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(client, /<bdi>\{accountDisplayEmail\(user\) \|\| .*?\}<\/bdi>/);
  assert.match(client, /type="email" dir="ltr" autoComplete="email"/);
  assert.match(client, /type="password" dir="ltr"/);
  assert.match(client, /dir=\{type === 'url' \? 'ltr' : undefined\}/);
  assert.match(client, /<bdi>\{i\.version\}<\/bdi>/);
});

test('white paper sections provide a responsive return to the contents', () => {
  const paper = fs.readFileSync('app/whitepaper/whitepaper-content.js', 'utf8');
  const css = fs.readFileSync('app/whitepaper/whitepaper.css', 'utf8');
  assert.match(paper, /id="wp-contents"/);
  assert.equal((paper.match(/<BackToContents label=\{backToContentsTranslations\[lang\]\} contentsRef=\{contentsRef\} \/>/g) || []).length, 9);
  assert.match(paper, /contentsRef\.current\.open = true/);
  assert.match(paper, /href="#wp-contents"/);
  assert.match(css, /\.wp-back-to-contents \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 900px\) \{\s*\.wp-back-to-contents/);
});

test('menu decision and 3K colours use shared semantic tokens', () => {
  const css = fs.readFileSync('app/globals.css', 'utf8');
  for (const token of ['surface-know','surface-kinship','surface-kreate','surface-pillar-value','surface-danger','surface-danger-hover','border-danger','ink-danger','ink-danger-strong']) {
    assert.match(css, new RegExp(`--${token}:`));
  }
  for (const path of ['app/about/about.css', 'app/whitepaper/whitepaper.css', 'app/components/studio.css']) {
    const styles = fs.readFileSync(path, 'utf8');
    assert.doesNotMatch(styles, /#(?:243f35|34422c|343a43|ffffff18|3a2424|4c2827|df8f84|ffcbc3|ffe3de)\b/i, path);
  }
});

test('3K value text remains readable in both overview and white paper', () => {
  const about = fs.readFileSync('app/about/about.css', 'utf8');
  const whitepaper = fs.readFileSync('app/whitepaper/whitepaper.css', 'utf8');
  assert.match(about, /\.pillar-values span \{[^}]*font-size:\s*13px/);
  assert.match(whitepaper, /\.wp-pillars span \{[^}]*font-size:\s*14px/);
});

test('footer navigation has a visible localized label and retains every route', () => {
  const footer = fs.readFileSync('app/components/site-footer.js', 'utf8');
  assert.match(footer, /className="footer-nav-label">\{labels\[7\]\}/);
  assert.match(footer, /aria-label=\{labels\[7\]\}/);
  assert.match(footer, /aria-current=\{normalize\(pathname\) === normalize\(href\) \? 'page' : undefined\}/);
  for (const labels of Object.values(require('../data/footer-translations.json'))) assert.ok(labels[7].trim());
});


test('both documents offer localized return links that open their section map', () => {
  const labels = require('../data/back-to-contents-translations.json');
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(require('../data/translations.json')).sort());
  for (const label of Object.values(labels)) assert.ok(label.trim());
  for (const path of ['app/about/about-content.js', 'app/whitepaper/whitepaper-content.js']) {
    const source = fs.readFileSync(path, 'utf8');
    assert.match(source, /contentsRef\.current\.open = true/);
    assert.match(source, /label=\{backToContentsTranslations\[lang\]\}/);
  }
});


test('submission form guidance is localized and its list shortcut targets the list', () => {
  const labels = require('../data/studio-form-guidance.json');
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(require('../data/translations.json')).sort());
  for (const pair of Object.values(labels)) assert.ok(pair.length === 2 && pair.every(text => text.trim()));
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(client, /href="#studio-submissions"/);
  assert.match(client, /id="studio-submissions"/);
  assert.match(client, /className="required-mark" aria-hidden="true"/);
  assert.match(client, /formGuidance\[lang\]\[0\]/);
});

test('long text fields have localized, accessible counts matching browser limits', () => {
  const labels = require('../data/character-count-translations.json');
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(require('../data/translations.json')).sort());
  for (const text of Object.values(labels)) assert.ok(text.includes('{used}') && text.includes('{max}'));
  const client = fs.readFileSync('app/components/studio-client.js', 'utf8');
  assert.match(client, /aria-describedby=\{\[hintId,props\['aria-describedby'\]\]/);
  assert.match(client, /value\.length/);
  assert.match(client, /maxLength=\{maxLength\}/);
  assert.equal((client.match(/<LimitedTextarea /g) || []).length, 6);
  const css = fs.readFileSync('app/components/studio.css', 'utf8');
  assert.match(css, /\.studio-card > p:not\(\.studio-submission-links\):not\(\.studio-pr-link\) \{ white-space: pre-wrap/);
});
