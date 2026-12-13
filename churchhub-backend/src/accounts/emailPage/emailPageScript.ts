import accountsEN from '@church-hub/locales/en/accounts.json'
import accountsRO from '@church-hub/locales/ro/accounts.json'

/** JSON that is safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

/**
 * The email sign-in page's behaviour: the texts in the visitor's language
 * (the saved choice the web app shares on this host, else the browser's,
 * else English); asks better-auth for a code (in that language), signs in
 * with it, then goes on to finish the sign-in. better-auth's routes are
 * reached relative to the page, so it works under any public base.
 */
export const emailPageScript = `
const TEXTS = ${scriptJson({ en: accountsEN.emailPage, ro: accountsRO.emailPage })}
const saved = (() => { try { return localStorage.getItem('church-hub-language') } catch { return null } })()
const LANG = [saved, ...navigator.languages].filter(Boolean)
  .map((tag) => tag.slice(0, 2).toLowerCase()).find((code) => TEXTS[code]) || 'en'
const T = TEXTS[LANG]
document.documentElement.lang = LANG
const text = (key) => key.split('.').reduce((at, part) => at?.[part], T) ?? key
for (const node of document.querySelectorAll('[data-t]')) node.textContent = text(node.dataset.t)
document.title = T.title

const page = document.body.dataset
const $ = (id) => document.getElementById(id)
const emailForm = $('email-form'), codeForm = $('code-form'), error = $('error')
let email = ''

function showError(code) {
  const known = T.errors[String(code || '').toLowerCase()]
  error.textContent = known || T.errors.failed
  error.hidden = false
}

async function call(path, body) {
  const response = await fetch(new URL('../../accounts' + path, location.href), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': LANG, 'X-Church-Hub-Flow': page.flow },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (response?.ok) return null
  const answer = await response?.json().catch(() => null)
  return answer?.code || (response?.status === 429 ? 'rate_limited' : 'failed')
}

function busy(form, on) {
  for (const control of form.querySelectorAll('button,input')) control.disabled = on
}

async function sendCode() {
  error.hidden = true
  busy(emailForm, true)
  busy(codeForm, true)
  const failed = await call('/email-otp/send-verification-otp', { email, type: 'sign-in' })
  busy(emailForm, false)
  busy(codeForm, false)
  if (failed) return showError(failed)
  $('sent-to').textContent = T.sentTo.replace('{{email}}', email)
  emailForm.hidden = true
  codeForm.hidden = false
  $('code').value = ''
  $('code').focus()
}

emailForm.addEventListener('submit', (event) => {
  event.preventDefault()
  email = $('email').value.trim().toLowerCase()
  sendCode()
})

codeForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  error.hidden = true
  busy(codeForm, true)
  const failed = await call('/sign-in/email-otp', { email, otp: $('code').value.trim() })
  if (failed) {
    busy(codeForm, false)
    return showError(failed)
  }
  location.replace(new URL('finish?flow=' + page.flow, location.href))
})

$('resend').addEventListener('click', () => sendCode())
$('other-email').addEventListener('click', () => {
  error.hidden = true
  codeForm.hidden = true
  emailForm.hidden = false
  $('email').focus()
})
$('email').focus()
`
