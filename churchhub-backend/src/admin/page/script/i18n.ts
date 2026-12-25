import adminEN from '@church-hub/locales/en/admin.json'
import adminRO from '@church-hub/locales/ro/admin.json'

/** JSON that is safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

/**
 * The panel's texts, in English and Romanian (the app's own locale files,
 * namespace "admin"), picked the way the app picks its language: the saved
 * choice (localStorage "church-hub-language", shared with the web app on
 * the same host), else the browser's languages, else English.
 *
 * The markup names its texts by key (data-t for the text, data-t-<attr>
 * for an attribute), filled in by translatePage(); the scripts call t()
 * and tn() (plurals, i18next's key_one/_few/_other). An API error is shown
 * by its code (errors.<code>), never in the server's words.
 */
export const i18nScript = `
const TEXTS = ${scriptJson({ en: adminEN, ro: adminRO })}
const LANGUAGE_KEY = 'church-hub-language'

function savedLanguage() {
  try { return localStorage.getItem(LANGUAGE_KEY) } catch { return null }
}
const LANG = [savedLanguage(), ...navigator.languages].filter(Boolean)
  .map((tag) => tag.slice(0, 2).toLowerCase()).find((code) => TEXTS[code]) || 'en'
/** Dates and numbers: the browser's own variant of the panel's language (en-GB stays en-GB). */
const LOCALE = navigator.languages.find((tag) => tag.toLowerCase().startsWith(LANG)) || LANG
const pluralRules = new Intl.PluralRules(LOCALE)

function lookup(key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), TEXTS[LANG])
}

/** The text at key, with {{name}} filled from vars. */
function t(key, vars = {}) {
  const text = lookup(key)
  if (typeof text !== 'string') { console.error('[admin] missing text', key); return key }
  return text.replace(/\\{\\{(\\w+)\\}\\}/g, (_, name) => String(vars[name] ?? ''))
}

/** The plural form of key for count (key_one, key_few, …, else key_other), count formatted. */
function tn(key, count, vars = {}) {
  const form = key + '_' + pluralRules.select(count)
  return t(typeof lookup(form) === 'string' ? form : key + '_other', { ...vars, count: numbers.format(count) })
}

/** The error an API call failed with, in the panel's words: by its code, else its status. */
function errorText(status, body) {
  if (body.code === 'not_published' && body.sourceId) return t('errors.sourceNotPublished', { sourceId: body.sourceId })
  return typeof lookup('errors.' + body.code) === 'string' ? t('errors.' + body.code) : t('errors.unknown', { status })
}

function translatePage() {
  document.documentElement.lang = LANG
  document.title = t('page.title')
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t)
  for (const attr of ['placeholder', 'aria-label', 'title', 'alt']) {
    for (const node of document.querySelectorAll('[data-t-' + attr + ']')) node.setAttribute(attr, t(node.getAttribute('data-t-' + attr)))
  }
}

/** The other language, saved for the panel and the web app alike. */
function switchLanguage() {
  try { localStorage.setItem(LANGUAGE_KEY, LANG === 'ro' ? 'en' : 'ro') } catch {}
  location.reload()
}
`
