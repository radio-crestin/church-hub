import { icon } from '../icons'

/**
 * Cloud backup accounts: the accounts (searchable by email, 25 a page)
 * with one account's quota, pause, reconcile and delete; and what deleted
 * accounts keep until they are purged.
 */
const markup = `
<section class="section" id="section-backups" hidden>
  <div class="segmented" role="group" aria-label="Accounts view">
    <button type="button" id="accountsTab" aria-pressed="true">Accounts</button>
    <button type="button" id="deletedTab" aria-pressed="false">Deleted accounts</button>
  </div>
  <div class="split" id="accountsView">
    <div class="panel">
      <div class="toolbar">
        <label class="search">${icon('search')}<input id="accountSearch" type="search" placeholder="Search by email" aria-label="Search accounts by email"></label>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Email</th><th>Usage</th><th class="opt">Last backup</th><th>Status</th></tr></thead>
        <tbody id="accounts"></tbody>
      </table></div>
      <div class="list-foot"><span class="hint" id="pageInfo" role="status"></span><button type="button" class="btn" id="prev">Previous</button><button type="button" class="btn" id="next">Next</button></div>
    </div>
    <aside class="panel detail is-empty" id="accountDetail" aria-label="Account">
      <p class="hint" id="detailEmpty">Pick an account to see its backups and change its quota.</p>
      <div class="detail" id="detailBody" hidden>
        <div><h2 id="dEmail"></h2><p class="message" id="message" role="status"></p></div>
        <dl class="facts" id="dFacts"></dl>
        <div class="block">
          <h3>Quota</h3>
          <div class="actions"><input id="quotaGb" type="number" min="0" max="50" step="0.5" aria-label="Quota in GB" class="narrow"><span class="hint">GB</span><button type="button" class="btn primary" id="saveQuota">Save</button><button type="button" class="btn" id="defaultQuota">Use default</button></div>
        </div>
        <div class="block">
          <h3>Uploads</h3>
          <div class="actions"><button type="button" class="btn" id="suspend"></button><button type="button" class="btn" id="reconcile">Reconcile usage</button></div>
        </div>
        <div class="block">
          <h3>Backups</h3>
          <div class="table-wrap scroll-list"><table class="data"><thead><tr><th>Made</th><th class="num">Size</th><th class="opt">App</th></tr></thead><tbody id="dBackups"></tbody></table></div>
        </div>
        <div class="block">
          <h3>Delete account</h3>
          <p class="hint">Deletes every backup and signs the account out everywhere. Type the account’s email to confirm.</p>
          <div class="actions"><input id="confirmDelete" class="grow" autocomplete="off" aria-label="Email to confirm"><button type="button" class="btn outline" id="deleteAccount" disabled>Delete</button></div>
        </div>
      </div>
    </aside>
  </div>
  <div class="panel" id="deletedView" hidden>
    <p class="intro">What a deleted account keeps: only its limits (pause, quota, today’s uploads), purged 90 days after deletion. A new sign-in with the same Google account takes them back.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Account id</th><th class="opt">Deleted</th><th>Uploads</th><th class="opt">Quota</th><th class="opt">Purged on</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody id="deleted"></tbody>
    </table></div>
    <p class="message" id="deletedMessage" role="status"></p>
  </div>
</section>`

const accountsScript = `
let page = 1, accountLoad = 0, current = null, currentAccount = null

function usageCell(a) {
  const fill = el('span')
  fill.style.width = Math.min(100, a.quotaBytes ? (100 * a.usedBytes) / a.quotaBytes : 100) + '%'
  return el('td', { className: 'nowrap' }, size(a.usedBytes) + ' of ' + size(a.quotaBytes), el('div', { className: 'bar' }, fill))
}
function statusCell(a) {
  return el('td', {}, el('span', { className: 'status' }, el('span', { className: a.suspended ? 'dot off' : 'dot' }), a.suspended ? 'Paused' : 'Active'))
}

async function loadAccounts(quiet = false) {
  const load = ++accountLoad
  if (!quiet) showLoading($('accounts'), 4)
  try {
    const data = await api('/accounts?query=' + encodeURIComponent($('accountSearch').value.trim()) + '&page=' + page)
    if (load !== accountLoad) return
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize))
    $('pageInfo').textContent = 'Page ' + page + ' of ' + pages + ' · ' + plural(data.total, 'account', 'accounts')
    $('prev').disabled = page <= 1; $('next').disabled = page >= pages
    if (!data.accounts.length) return showState($('accounts'), 4, $('accountSearch').value.trim() ? 'No account’s email matches.' : 'No one has signed in to cloud backup yet.')
    showRows($('accounts'), data.accounts.map((a) => openableRow(a.email || '(deleted)', '', [usageCell(a), cell(when(a.lastBackupAt), 'nowrap opt'), statusCell(a)], () => openAccount(a.id, true), current === a.id)))
  } catch (error) { if (load === accountLoad) showError($('accounts'), 4, 'the accounts', error, () => loadAccounts()) }
}

async function openAccount(id, reveal) {
  current = id
  $('message').textContent = ''
  try {
    const a = await api('/accounts/' + id)
    currentAccount = a
    $('detailEmpty').hidden = true; $('detailBody').hidden = false
    $('dEmail').replaceChildren(...breakable(a.email || '(deleted)'))
    const facts = [
      ['Usage', size(a.usedBytes) + ' of ' + size(a.quotaBytes) + (a.quotaOverride === null ? ' (default)' : ' (custom)')],
      ['Uploading', size(a.reservedBytes)], ['Backups', count(a.backupCount)], ['Signed-in PCs', count(a.sessions)],
      ['Created', when(a.createdAt)], ['Last sign-in', when(a.lastSignInAt)], ['Last backup', when(a.lastBackupAt)],
      ['Last reconcile', when(a.lastReconciledAt)], ['Account id', a.id],
    ]
    $('dFacts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v, className: k === 'Account id' ? 'mono' : '' })]))
    $('quotaGb').value = String(Math.round((a.quotaBytes / GB) * 10) / 10)
    $('suspend').textContent = a.suspended ? 'Resume uploads' : 'Pause uploads'
    $('dBackups').replaceChildren(...(a.backups.length
      ? a.backups.map((b) => el('tr', {}, cell(when(b.createdAt), 'nowrap'), cell(size(b.sizeBytes), 'num'), cell(b.appVersion, 'opt')))
      : [el('tr', {}, el('td', { colSpan: 3, className: 'state', textContent: 'No backups yet.' }))]))
    $('confirmDelete').value = ''; $('deleteAccount').disabled = true
    if (reveal) revealDetail($('accountDetail'))
  } catch (error) { if (!(error instanceof SignedOut)) $('message').textContent = 'Couldn’t open the account: ' + error.message }
  loadAccounts(true)
}

/** A change to the open account: its message, then the account read again. */
async function act(work, done) {
  const buttons = $('detailBody').querySelectorAll('button')
  buttons.forEach((b) => { b.disabled = true })
  $('message').textContent = 'Saving…'
  try { await work(); await openAccount(current, false); $('message').textContent = done }
  catch (error) { $('message').textContent = error.message }
  finally { buttons.forEach((b) => { b.disabled = b.id === 'deleteAccount' }) }
}
const change = (path, method, body) => () => api('/accounts/' + current + path, { method, body: JSON.stringify(body) })

$('accountSearch').addEventListener('input', debounced(() => { page = 1; loadAccounts() }, 250))
$('prev').onclick = () => { page--; loadAccounts() }
$('next').onclick = () => { page++; loadAccounts() }
$('saveQuota').onclick = () => act(change('/quota', 'PUT', { quotaBytes: Math.round(Number($('quotaGb').value) * GB) }), 'Quota saved')
$('defaultQuota').onclick = () => act(change('/quota', 'PUT', { quotaBytes: null }), 'Back to the default quota')
$('suspend').onclick = () => act(change('/suspended', 'PUT', { suspended: !currentAccount.suspended }), currentAccount.suspended ? 'Uploads resumed' : 'Uploads paused')
$('reconcile').onclick = () => act(change('/reconcile', 'POST', {}), 'Usage recomputed')
$('confirmDelete').oninput = () => {
  const typed = $('confirmDelete').value.trim()
  $('deleteAccount').disabled = !currentAccount || (typed !== currentAccount.email && typed !== currentAccount.id)
}
$('deleteAccount').onclick = async () => {
  try {
    await api('/accounts/' + current, { method: 'DELETE', body: JSON.stringify({ confirm: $('confirmDelete').value.trim() }) })
    current = null; currentAccount = null
    $('detailBody').hidden = true; $('detailEmpty').hidden = false
    $('detailEmpty').textContent = 'Account deleted, with all its backups. Pick another account to see it.'
    loadAccounts()
  } catch (error) { $('message').textContent = error.message }
}
`

const deletedScript = `
async function loadDeleted() {
  showLoading($('deleted'), 6)
  try {
    const { tombstones } = await api('/tombstones')
    if (!tombstones.length) return showState($('deleted'), 6, 'No deleted accounts are waiting to be purged.')
    showRows($('deleted'), tombstones.map((t) => el('tr', {},
      cell(t.accountId.slice(0, 12) + '…', 'mono'), cell(when(t.deletedAt), 'nowrap opt'), cell(t.suspended ? 'Paused' : 'Allowed'),
      cell(t.quotaBytes === null ? 'Default' : size(t.quotaBytes), 'opt'), cell(day(t.purgeAt), 'nowrap opt'),
      el('td', { className: 'num' }, button('Purge now', () => purge(t.accountId), 'btn outline')))))
  } catch (error) { showError($('deleted'), 6, 'the deleted accounts', error, loadDeleted) }
}
async function purge(accountId) {
  if (!confirm('Purge what this deleted account keeps now? Its limits are gone for good.')) return
  $('deletedMessage').textContent = ''
  try { await api('/tombstones/' + accountId, { method: 'DELETE', body: '{}' }); $('deletedMessage').textContent = 'Purged'; loadDeleted() }
  catch (error) { $('deletedMessage').textContent = error.message }
}

function showBackups(view) {
  $('accountsTab').setAttribute('aria-pressed', String(view === 'accounts')); $('deletedTab').setAttribute('aria-pressed', String(view === 'deleted'))
  $('accountsView').hidden = view !== 'accounts'; $('deletedView').hidden = view !== 'deleted'
  return view === 'accounts' ? loadAccounts() : loadDeleted()
}
$('accountsTab').onclick = () => showBackups('accounts')
$('deletedTab').onclick = () => showBackups('deleted')
SECTIONS.backups = { show: () => showBackups($('deletedView').hidden ? 'accounts' : 'deleted') }
`

export const backupsSection = { markup, script: accountsScript + deletedScript }
