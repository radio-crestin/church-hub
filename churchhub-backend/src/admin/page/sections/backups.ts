import { icon } from '../icons'

/**
 * Cloud backup accounts: the accounts (searchable by email, 25 a page)
 * with one account's quota, pause, reconcile and delete; and what deleted
 * accounts keep until they are purged.
 */
const markup = `
<section class="section" id="section-backups" hidden>
  <div class="segmented" role="group" data-t-aria-label="backups.viewLabel">
    <button type="button" id="accountsTab" aria-pressed="true" data-t="backups.accounts"></button>
    <button type="button" id="deletedTab" aria-pressed="false" data-t="backups.deleted"></button>
  </div>
  <div class="split" id="accountsView">
    <div class="panel">
      <div class="toolbar">
        <label class="search">${icon('search')}<input id="accountSearch" type="search" data-t-placeholder="backups.search" data-t-aria-label="backups.searchLabel"></label>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th data-t="backups.columns.email"></th><th data-t="backups.columns.usage"></th><th class="opt" data-t="backups.columns.lastBackup"></th><th data-t="backups.columns.status"></th></tr></thead>
        <tbody id="accounts"></tbody>
      </table></div>
      <div class="list-foot"><span class="hint" id="pageInfo" role="status"></span><button type="button" class="btn" id="prev" data-t="backups.previous"></button><button type="button" class="btn" id="next" data-t="backups.next"></button></div>
    </div>
    <aside class="panel detail is-empty" id="accountDetail" data-t-aria-label="backups.detailLabel">
      <p class="hint" id="detailEmpty" data-t="backups.pick"></p>
      <div class="detail" id="detailBody" hidden>
        <div><h2 id="dEmail"></h2><p class="message" id="message" role="status"></p></div>
        <dl class="facts" id="dFacts"></dl>
        <div class="block">
          <h3 data-t="backups.quota"></h3>
          <div class="actions"><input id="quotaGb" type="number" min="0" max="50" step="0.5" data-t-aria-label="backups.quotaLabel" class="narrow"><span class="hint" data-t="backups.gb"></span><button type="button" class="btn primary" id="saveQuota" data-t="backups.save"></button><button type="button" class="btn" id="defaultQuota" data-t="backups.useDefault"></button></div>
        </div>
        <div class="block">
          <h3 data-t="backups.uploads"></h3>
          <div class="actions"><button type="button" class="btn" id="suspend"></button><button type="button" class="btn" id="reconcile" data-t="backups.reconcile"></button></div>
        </div>
        <div class="block">
          <h3 data-t="backups.backups"></h3>
          <div class="table-wrap scroll-list"><table class="data"><thead><tr><th data-t="backups.backupColumns.made"></th><th class="num" data-t="backups.backupColumns.size"></th><th class="opt" data-t="backups.backupColumns.app"></th></tr></thead><tbody id="dBackups"></tbody></table></div>
        </div>
        <div class="block">
          <h3 data-t="backups.deleteHeading"></h3>
          <p class="hint" data-t="backups.deleteHint"></p>
          <div class="actions"><input id="confirmDelete" class="grow" autocomplete="off" data-t-aria-label="backups.confirmLabel"><button type="button" class="btn outline" id="deleteAccount" disabled data-t="backups.delete"></button></div>
        </div>
      </div>
    </aside>
  </div>
  <div class="panel" id="deletedView" hidden>
    <p class="intro" data-t="backups.deletedIntro"></p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th data-t="backups.deletedColumns.accountId"></th><th class="opt" data-t="backups.deletedColumns.deletedAt"></th><th data-t="backups.deletedColumns.uploads"></th><th class="opt" data-t="backups.deletedColumns.quota"></th><th class="opt" data-t="backups.deletedColumns.purgeOn"></th><th><span class="sr-only" data-t="backups.deletedColumns.actions"></span></th></tr></thead>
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
  return el('td', { className: 'nowrap' }, t('common.usage', { used: size(a.usedBytes), quota: size(a.quotaBytes) }), el('div', { className: 'bar' }, fill))
}
function statusCell(a) {
  return el('td', {}, el('span', { className: 'status' }, el('span', { className: a.suspended ? 'dot off' : 'dot' }), a.suspended ? t('backups.paused') : t('backups.active')))
}

async function loadAccounts(quiet = false) {
  const load = ++accountLoad
  if (!quiet) showLoading($('accounts'), 4)
  try {
    const data = await api('/accounts?query=' + encodeURIComponent($('accountSearch').value.trim()) + '&page=' + page)
    if (load !== accountLoad) return
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize))
    $('pageInfo').textContent = t('backups.pageInfo', { page: count(page), pages: count(pages), accounts: tn('backups.count', data.total) })
    $('prev').disabled = page <= 1; $('next').disabled = page >= pages
    if (!data.accounts.length) return showState($('accounts'), 4, $('accountSearch').value.trim() ? t('backups.noMatch') : t('backups.none'))
    showRows($('accounts'), data.accounts.map((a) => openableRow(a.email || t('backups.deletedEmail'), '', [usageCell(a), cell(when(a.lastBackupAt), 'nowrap opt'), statusCell(a)], () => openAccount(a.id, true), current === a.id)))
  } catch (error) { if (load === accountLoad) showError($('accounts'), 4, 'backups.loadFailed', error, () => loadAccounts()) }
}

async function openAccount(id, reveal) {
  current = id
  $('message').textContent = ''
  try {
    const a = await api('/accounts/' + id)
    currentAccount = a
    $('detailEmpty').hidden = true; $('detailBody').hidden = false
    $('dEmail').replaceChildren(...breakable(a.email || t('backups.deletedEmail')))
    const usage = { used: size(a.usedBytes), quota: size(a.quotaBytes) }
    const facts = [
      ['usage', a.quotaOverride === null ? t('backups.usageDefault', usage) : t('backups.usageCustom', usage)],
      ['uploading', size(a.reservedBytes)], ['backups', count(a.backupCount)], ['sessions', count(a.sessions)],
      ['created', when(a.createdAt)], ['lastSignIn', when(a.lastSignInAt)], ['lastBackup', when(a.lastBackupAt)],
      ['lastReconcile', when(a.lastReconciledAt)], ['id', a.id],
    ]
    $('dFacts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: t('backups.facts.' + k) }), el('dd', { textContent: v, className: k === 'id' ? 'mono' : '' })]))
    $('quotaGb').value = String(Math.round((a.quotaBytes / GB) * 10) / 10)
    $('suspend').textContent = a.suspended ? t('backups.resume') : t('backups.pause')
    $('dBackups').replaceChildren(...(a.backups.length
      ? a.backups.map((b) => el('tr', {}, cell(when(b.createdAt), 'nowrap'), cell(size(b.sizeBytes), 'num'), cell(b.appVersion, 'opt')))
      : [el('tr', {}, el('td', { colSpan: 3, className: 'state', textContent: t('backups.noBackups') }))]))
    $('confirmDelete').value = ''; $('deleteAccount').disabled = true
    if (reveal) revealDetail($('accountDetail'))
  } catch (error) { if (!(error instanceof SignedOut)) $('message').textContent = t('backups.openFailed', { error: error.message }) }
  loadAccounts(true)
}

/** A change to the open account: its message, then the account read again. */
async function act(work, done) {
  const buttons = $('detailBody').querySelectorAll('button')
  buttons.forEach((b) => { b.disabled = true })
  $('message').textContent = t('common.saving')
  try { await work(); await openAccount(current, false); $('message').textContent = done }
  catch (error) { $('message').textContent = error.message }
  finally { buttons.forEach((b) => { b.disabled = b.id === 'deleteAccount' }) }
}
const change = (path, method, body) => () => api('/accounts/' + current + path, { method, body: JSON.stringify(body) })

$('accountSearch').addEventListener('input', debounced(() => { page = 1; loadAccounts() }, 250))
$('prev').onclick = () => { page--; loadAccounts() }
$('next').onclick = () => { page++; loadAccounts() }
$('saveQuota').onclick = () => act(change('/quota', 'PUT', { quotaBytes: Math.round(Number($('quotaGb').value) * GB) }), t('backups.quotaSaved'))
$('defaultQuota').onclick = () => act(change('/quota', 'PUT', { quotaBytes: null }), t('backups.defaultQuota'))
$('suspend').onclick = () => act(change('/suspended', 'PUT', { suspended: !currentAccount.suspended }), currentAccount.suspended ? t('backups.resumed') : t('backups.pausedDone'))
$('reconcile').onclick = () => act(change('/reconcile', 'POST', {}), t('backups.reconciled'))
$('confirmDelete').oninput = () => {
  const typed = $('confirmDelete').value.trim()
  $('deleteAccount').disabled = !currentAccount || (typed !== currentAccount.email && typed !== currentAccount.id)
}
$('deleteAccount').onclick = async () => {
  try {
    await api('/accounts/' + current, { method: 'DELETE', body: JSON.stringify({ confirm: $('confirmDelete').value.trim() }) })
    current = null; currentAccount = null
    $('detailBody').hidden = true; $('detailEmpty').hidden = false
    $('detailEmpty').textContent = t('backups.deletedDone')
    loadAccounts()
  } catch (error) { $('message').textContent = error.message }
}
`

const deletedScript = `
async function loadDeleted() {
  showLoading($('deleted'), 6)
  try {
    const { tombstones } = await api('/tombstones')
    if (!tombstones.length) return showState($('deleted'), 6, t('backups.noDeleted'))
    showRows($('deleted'), tombstones.map((tomb) => el('tr', {},
      cell(tomb.accountId.slice(0, 12) + '…', 'mono'), cell(when(tomb.deletedAt), 'nowrap opt'), cell(tomb.suspended ? t('backups.paused') : t('backups.allowed')),
      cell(tomb.quotaBytes === null ? t('backups.quotaDefault') : size(tomb.quotaBytes), 'opt'), cell(day(tomb.purgeAt), 'nowrap opt'),
      el('td', { className: 'num' }, button(t('backups.purgeNow'), () => purge(tomb.accountId), 'btn outline')))))
  } catch (error) { showError($('deleted'), 6, 'backups.deletedLoadFailed', error, loadDeleted) }
}
async function purge(accountId) {
  if (!confirm(t('backups.purgeConfirm'))) return
  $('deletedMessage').textContent = ''
  try { await api('/tombstones/' + accountId, { method: 'DELETE', body: '{}' }); $('deletedMessage').textContent = t('backups.purged'); loadDeleted() }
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
