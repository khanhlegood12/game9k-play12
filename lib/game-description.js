// Description files are source-linked data, not language detection. Malformed
// records must not supply a translated value or an asserted source language.
const LANGUAGES=new Set(['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function lookup(game,entries){
 if(!record(game)||typeof game.url!=='string'||!game.url||typeof game.desc!=='string'||!game.desc.trim()||!record(entries)||!Object.hasOwn(entries,game.url))return null;
 const entry=entries[game.url];return record(entry)&&Object.hasOwn(entry,'source')&&entry.source===game.desc?entry:null;
}
// A translation is usable only while the source description still matches.
function translatedGameDescription(game,lang,viDescriptions,multilingualDescriptions,englishDescriptions={}){
 if(!LANGUAGES.has(lang))return null;
 const entry=lookup(game,lang==='vi'?viDescriptions:lang==='en'?englishDescriptions:multilingualDescriptions);
 if(!entry||!Object.hasOwn(entry,lang)||typeof entry[lang]!=='string'||!entry[lang].trim())return null;
 // Legacy English translations have no provenance marker. When a marker is
 // supplied, only an exact English source marker is meaningful in this schema;
 // a contradictory or unknown marker must not assert a translation as valid.
 if(lang==='en'&&Object.hasOwn(entry,'sourceLanguage')&&(entry.sourceLanguage!=='en'||entry.en!==game.desc))return null;
 return entry[lang];
}
// Never infer source language from the characters or the interface locale.
function sourceDescriptionLanguage(game,englishDescriptions={}){
 const entry=lookup(game,englishDescriptions);
 return entry&&Object.hasOwn(entry,'sourceLanguage')&&entry.sourceLanguage==='en'&&Object.hasOwn(entry,'en')&&entry.en===game.desc&&typeof entry.en==='string'&&entry.en.trim()?'en':undefined;
}
module.exports={translatedGameDescription,sourceDescriptionLanguage};
