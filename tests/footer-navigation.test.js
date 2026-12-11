const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('shared footer retains primary destinations and logo', () => {
  const footer = fs.readFileSync('app/components/site-footer.js','utf8');
  for (const href of ['/','/about/','/whitepaper/','/funding/','/studio/','/admin/review/','/account/']) assert.ok(footer.includes("'" + href + "'"), href);
  assert.ok(footer.includes('<SiteBrand />'));
  assert.match(fs.readFileSync('app/layout.js','utf8'), /\{children\}<SiteFooter \/>/);
});
test('shared header displays the same logo and language control without top navigation', () => {
  const header = fs.readFileSync('app/components/site-header.js','utf8');
  assert.match(header, /<SiteBrand \/><LanguageSelector \/>/);
  assert.ok(!header.includes('<nav'));
  for (const file of ['app/catalog.js','app/components/studio-header.js','app/about/about-content.js','app/whitepaper/whitepaper-content.js']) assert.ok(fs.readFileSync(file,'utf8').includes('<SiteHeader />'), file);
  const css = fs.readFileSync('app/globals.css','utf8');
  assert.match(css, /\.studio-page \.language\s*\{\s*display:\s*inline-flex/);
});

test('footer translations cover every supported language and destination', () => {
  const translations = require('../data/footer-translations.json');
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const values of Object.values(translations)) assert.ok(values.length === 8 && values.every(value => typeof value === 'string' && value.trim()));
});
test('about and white paper do not embed the full markdown or project GitHub link', () => {
  for (const file of ['app/about/page.js', 'app/about/about-content.js', 'app/whitepaper/whitepaper-content.js']) {
    const page = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(page, /game9k-strategy\.md|ReactMarkdown|github\.com\/khanhlegood2\/giochi-playcombo/);
  }
});

test('footer identifies the current menu destination without duplicating the document footer logo', () => {
  const footer = fs.readFileSync('app/components/site-footer.js','utf8');
  assert.match(footer, /usePathname/);
  assert.match(footer, /aria-current=\{normalize\(pathname\) === normalize\(href\) \? 'page' : undefined\}/);
  for (const file of ['app/about/about-content.js', 'app/whitepaper/whitepaper-content.js']) {
    assert.doesNotMatch(fs.readFileSync(file,'utf8'), /<footer className="about-footer">/);
  }
});

test('Studio navigation warning covers every supported locale', () => {
  const prompts = require('../data/studio-navigation-confirm.json');
  const languages = require('../data/studio-translations.json');
  assert.deepEqual(Object.keys(prompts).sort(), Object.keys(languages).sort());
  for (const [lang, text] of Object.entries(prompts)) assert.ok(typeof text === 'string' && text.trim(), lang);
});

test('Studio profile pending status covers every supported locale', () => {
  const messages = require('../data/studio-profile-pending.json');
  const languages = require('../data/studio-translations.json');
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(languages).sort());
  for (const [lang, text] of Object.entries(messages)) assert.ok(typeof text === 'string' && text.trim(), lang);
});
