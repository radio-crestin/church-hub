/** Storage requests: the churches that asked us for storage for their livestream videos, until marked done. */
const markup = `
<section class="section" id="section-storage" hidden>
  <div class="panel">
    <p class="intro" data-t="storage.intro"></p>
    <p class="message" id="storageMessage" role="status"></p>
    <div class="table-wrap"><table class="data stacks">
      <thead><tr><th data-t="storage.columns.church"></th><th data-t="storage.columns.contact"></th><th class="opt" data-t="storage.columns.sent"></th><th></th></tr></thead>
      <tbody id="storageRows"></tbody>
    </table></div>
  </div>
</section>`

const script = `
function storageRow(request) {
  const contact = el('td', {}, el('span', { className: 'row-title' }, ...breakable(request.contact)))
  for (const text of [request.requestedBy, request.note]) if (text) contact.append(el('span', { className: 'sub', textContent: text }))
  const done = button(t('storage.done'), async () => {
    done.disabled = true
    try {
      await api('/churches/' + request.churchId + '/storage-request', { method: 'PUT', body: JSON.stringify({ done: true }) })
      await loadStorage()
      $('storageMessage').textContent = t('storage.marked', { church: request.church })
    } catch (error) {
      done.disabled = false
      if (!(error instanceof SignedOut)) $('storageMessage').textContent = t('storage.failed', { error: error.message })
    }
  })
  const name = el('td', {}, el('span', { className: 'row-title', textContent: request.church }), el('span', { className: 'sub mono opt', textContent: request.churchId }))
  return el('tr', {}, name, contact, cell(when(request.requestedAt), 'nowrap opt'), el('td', { className: 'num' }, done))
}

async function loadStorage() {
  $('storageMessage').textContent = ''
  showLoading($('storageRows'), 4, 3)
  try {
    const { requests } = await api('/directory/storage-requests')
    if (!requests.length) return showState($('storageRows'), 4, t('storage.none'))
    showRows($('storageRows'), requests.map(storageRow))
  } catch (error) { showError($('storageRows'), 4, 'storage.loadFailed', error, loadStorage) }
}
SECTIONS.storage = { show: loadStorage }
`

export const storageSection = { markup, script }
