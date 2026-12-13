'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LANGUAGES, validateDescriptions, selectDescriptions, resolveCategoryDecision } = require('../lib/studio-submission-content');

test('English is always required; an English interface needs only one description', () => {
  assert.deepEqual(validateDescriptions(' English ', 'en', ''), {en:'English'});
  assert.throws(() => validateDescriptions(' ', 'en', ''), /English/);
  assert.throws(() => validateDescriptions('English', 'vi', ''), /localized/);
  assert.throws(() => validateDescriptions('English', 'unknown', 'text'), /language/);
  for (const lang of LANGUAGES.filter(value => value !== 'en')) assert.deepEqual(validateDescriptions('English', lang, ' Local '), {en:'English', [lang]:'Local'});
  assert.equal(validateDescriptions('😀'.repeat(1500), 'en').en.length, 3000);
  assert.throws(() => validateDescriptions('😀'.repeat(1500)+'a', 'en'), /English/);
  assert.equal(validateDescriptions('English', 'ja', '😀'.repeat(1500)).ja.length, 3000);
  assert.throws(() => validateDescriptions('English', 'ja', '😀'.repeat(1501)), /localized/);
});

test('description whitespace uses ECMAScript trim and retains interior whitespace', () => {
  const whitespace='\u0009\u000a\u000b\u000c\u000d \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  for (const char of whitespace) {
    assert.throws(() => validateDescriptions(char, 'en'), /English/);
    assert.throws(() => validateDescriptions('English','fr',char), /localized/);
    assert.deepEqual(validateDescriptions(char+'English'+char,'fr',char+'Local'+char),{en:'English',fr:'Local'});
  }
  assert.deepEqual(validateDescriptions(whitespace+'A\u00a0B'+whitespace,'fr',whitespace+'C\u2003D'+whitespace),{en:'A\u00a0B',fr:'C\u2003D'});
});

test('language changes select text without mutating or relabeling other drafts', () => {
  const drafts = { en:'English', vi:'Tiếng Việt', fr:'Français' };
  assert.deepEqual(selectDescriptions(drafts, 'vi'), {en:'English',vi:'Tiếng Việt'});
  assert.deepEqual(selectDescriptions(drafts, 'en'), {en:'English'});
  assert.deepEqual(selectDescriptions(drafts, 'fr'), {en:'English',fr:'Français'});
  assert.deepEqual(drafts, { en:'English', vi:'Tiếng Việt', fr:'Français' });
  assert.throws(() => selectDescriptions(drafts, 'ja'), /localized/);
});

test('review can reassign an existing category or create a distinct named category', () => {
  const registry=[{slug:'sport',name:'Sports',keys:['sports','soccer']},{slug:'puzzle',name:'Puzzle',keys:['puzzle']}];
  assert.deepEqual(resolveCategoryDecision(registry,{kind:'existing',key:'soccer'}),{kind:'existing',key:'soccer'});
  assert.deepEqual(resolveCategoryDecision(registry,{kind:'new',name:'  Word games  ',key:'word-games'}),{kind:'new',name:'Word games',key:'word-games'});
  for (const decision of [{kind:'existing',key:'unknown'},{kind:'new',name:' Sports ',key:'new-sports'},{kind:'new',name:'New',key:'sport'},{kind:'new',name:'New',key:'soccer'},{kind:'new',name:'New',key:'../unsafe'},{kind:'new',name:'X\nY',key:'xy'}]) assert.throws(()=>resolveCategoryDecision(registry,decision));
  assert.throws(()=>resolveCategoryDecision([...registry,{slug:'another',name:'Other',keys:['puzzle']}],{kind:'existing',key:'puzzle'}),/Duplicate/);
});


test('new category preview rejects names already used in any interface language',()=>{
  const {isPublishedCategoryName:used}=require('../lib/studio-submission-content');
  const categories=require('../data/categories.json'),translations=require('../data/translations.json');
  for(const lang of LANGUAGES)for(const group of categories)assert.equal(used('  '+translations[lang][13][group.index]+'  ',categories,translations),true,`${lang}:${group.slug}`);
  assert.equal(used('  Ｐｕｚｚｌｅ  ',categories,translations),true);assert.equal(used('A unique fictional label',categories,translations),false);
  assert.throws(()=>used('anything',categories,{...translations,ja:[]}),/Invalid category labels/);
});
