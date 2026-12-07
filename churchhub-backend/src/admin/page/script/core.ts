/**
 * The admin page's shared script: the API client (with the web app's
 * session refresh when the panel's session expires), DOM and formatting
 * helpers, and the list states every table shows (loading, empty, error).
 * Every value from the API is written with textContent, never as HTML.
 */
export const coreScript = `
const $ = (id) => document.getElementById(id)
const GB = 1024 ** 3
let csrf = ''

class SignedOut extends Error {}

/** An element with properties (className, textContent, type, …) and children (nodes or text). */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
const cell = (text, className = '') => el('td', { className, textContent: text })
const icon = (name) => $('icon-' + name).content.firstElementChild.cloneNode(true)
function button(label, onclick, className = 'btn') {
  return el('button', { type: 'button', className, textContent: label, onclick })
}

const numbers = new Intl.NumberFormat()
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const days = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const count = (n) => numbers.format(n)
const size = (bytes) => bytes >= GB ? (bytes / GB).toFixed(1) + ' GB' : bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB'
const when = (ms) => ms ? dates.format(new Date(ms)) : 'Never'
const day = (ms) => days.format(new Date(ms))
const plural = (n, one, many) => count(n) + ' ' + (n === 1 ? one : many)

/** Loading: a few static placeholder rows, as wide as the table. */
function showLoading(body, columns, rows = 5) {
  body.replaceChildren(...Array.from({ length: rows }, () =>
    el('tr', {}, ...Array.from({ length: columns }, () => el('td', {}, el('span', { className: 'skeleton' }))))))
  body.closest('table').setAttribute('aria-busy', 'true')
}

/** One row across the table: what is (not) there, and a retry when loading failed. */
function showState(body, columns, text, retry) {
  const td = el('td', { colSpan: columns, className: 'state' }, el('p', { textContent: text }))
  if (retry) td.append(button('Try again', retry))
  body.replaceChildren(el('tr', {}, td))
  body.closest('table').removeAttribute('aria-busy')
}

function showRows(body, rows) {
  body.replaceChildren(...rows)
  body.closest('table').removeAttribute('aria-busy')
}

/** A failed load, shown in its table (a signed-out panel shows the sign-in instead). */
function showError(body, columns, what, error, retry) {
  if (error instanceof SignedOut) return
  showState(body, columns, 'Couldn’t load ' + what + ': ' + error.message, retry)
}

/** Text that may wrap after "@", "." and "/" (long emails, ids), as nodes. */
const breakable = (text) => text.split(/(?<=[@./])/).flatMap((part, index) => index ? [el('wbr'), part] : [part])

/** A row that opens its item: the first cell's button for the keyboard, the whole row for the pointer. */
function openableRow(title, sub, cells, open, selected) {
  const name = el('button', { type: 'button', className: 'row-link' }, ...breakable(title))
  if (selected) name.setAttribute('aria-current', 'true')
  const first = el('td', {}, name)
  if (sub) first.append(el('span', { className: 'sub', textContent: sub }))
  const tr = el('tr', { className: selected ? 'openable selected' : 'openable' }, first, ...cells)
  tr.addEventListener('click', open)
  return tr
}

function markSelected(body, row) {
  for (const tr of body.querySelectorAll('tr.openable')) {
    const selected = tr === row
    tr.classList.toggle('selected', selected)
    const name = tr.querySelector('.row-link')
    if (selected) name.setAttribute('aria-current', 'true'); else name.removeAttribute('aria-current')
  }
}

/** On a narrow screen the detail pane sits under its list: bring it into view. */
function revealDetail(pane) {
  pane.classList.remove('is-empty')
  if (!matchMedia('(min-width: 1200px)').matches) pane.scrollIntoView({ block: 'start' })
}

/** Runs after the user stops typing. */
function debounced(work, ms = 300) {
  let timer
  return () => { clearTimeout(timer); timer = setTimeout(work, ms) }
}

/** The panel's API, relative to the page (works under any base's prefix). */
async function send(path, options = {}) {
  const response = await fetch('admin/api' + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...(options.headers || {}) },
    credentials: 'same-origin',
  })
  const body = await response.json().catch(() => ({}))
  return { response, body }
}

async function loadSession() {
  const { response, body } = await send('/session')
  if (!response.ok) throw new Error(body.error || 'Signed out')
  csrf = body.csrfToken
  $('adminEmail').textContent = body.email; $('adminEmail').title = body.email
  $('openWebApp').hidden = !body.webAppUrl
  if (body.webAppUrl) $('openWebApp').href = body.webAppUrl
}

/** The web app's session re-issues the panel's cookie for an allowlisted admin. */
async function refreshSession() {
  const response = await fetch('sync/member/session/refresh', { method: 'POST', credentials: 'same-origin' }).catch(() => null)
  return Boolean(response && response.ok)
}

/** One refresh (and a new CSRF token) shared by every call that found the session expired. */
let renewing = null
function renewSession() {
  renewing ??= refreshSession()
    .then((ok) => ok && loadSession().then(() => true, () => false))
    .finally(() => { renewing = null })
  return renewing
}

const expired = ({ response, body }) => response.status === 403 && body.code === 'forbidden'

/** A call; when the session expired, one refresh and one retry, else the sign-in. */
async function api(path, options = {}) {
  let answer = await send(path, options)
  if (expired(answer)) {
    if (await renewSession()) answer = await send(path, options)
    if (expired(answer)) { showSignedOut(); throw new SignedOut('Signed out') }
  }
  if (!answer.response.ok) throw new Error(answer.body.error || ('HTTP ' + answer.response.status))
  return answer.body
}

/** An audit entry's action in words: named events, else the call without the panel's prefix. */
const EVENTS = { sign_in: 'Signed in', open_church: 'Opened a church', revoke_admin_device: 'Removed an admin’s device' }
function actionText(entry) {
  return EVENTS[entry.action] || entry.action.replace(/^(\\S+) .*?\\/admin\\/api/, '$1 ').replace(/[0-9a-f]{64}/g, (id) => id.slice(0, 8) + '…')
}

/** An audit entry's action cell: the action, and on phones (where the Admin column is hidden) who did it. */
function actionCell(entry) {
  return el('td', {}, ...breakable(actionText(entry)), el('span', { className: 'sub phone-only', textContent: entry.admin || 'Not signed in' }))
}
`
