import { inlineJson } from './inlineJson'
import { LOCALE_CHOICE_KEY, LOCALES, pagePath } from '../site'

/**
 * Crawlers and automated browsers stay on the page they asked for, so search
 * engines index both languages (each page also names the other, hreflang).
 */
const ROBOTS =
  /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|preview/i

const PATHS = Object.fromEntries(
  LOCALES.map((locale) => [locale, pagePath(locale)]),
)

/**
 * Runs before the first paint: sends the visitor to the page in their
 * language. A choice made with the language switch wins (src/client/language.ts);
 * else the first of the browser's languages the page has, else English.
 * No storage (blocked cookies): the visitor stays where they are. Inline, so
 * nothing flashes; the CSP allows it by its sha256 hash (deploy/securityHeaders.ts).
 */
export const LANGUAGE_SCRIPT = `(function(){try{if(${ROBOTS}.test(navigator.userAgent))return;var paths=${inlineJson(PATHS)};var here=document.documentElement.lang;var want=localStorage.getItem(${inlineJson(LOCALE_CHOICE_KEY)});if(!paths[want]){want='en';var langs=navigator.languages||[navigator.language];for(var i=0;i<langs.length;i++){var code=String(langs[i]).slice(0,2).toLowerCase();if(paths[code]){want=code;break}}}if(want!==here)location.replace(paths[want]+location.search+location.hash)}catch(e){}})()`
