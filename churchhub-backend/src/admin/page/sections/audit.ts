import { icon } from '../icons'

/** Audit log: the newest entries (100, 200 or 500), filtered in the page by admin, action or target. */
const markup = `
<section class="section" id="section-audit" hidden>
  <div class="panel">
    <div class="toolbar">
      <label class="search">${icon('search')}<input id="auditFilter" type="search" placeholder="Filter by admin, action or target" aria-label="Filter the audit log"></label>
      <label class="field-inline"><span class="hint">Show</span><select id="auditLimit"><option value="100">Newest 100</option><option value="200">Newest 200</option><option value="500">Newest 500</option></select></label>
      <label class="field-inline"><input type="checkbox" id="auditChanges"><span>Changes only</span></label>
      <span class="hint" id="auditCount" role="status"></span>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>When</th><th class="opt">Admin</th><th>Action</th><th class="opt">Change</th><th class="num">Status</th></tr></thead>
      <tbody id="audit"></tbody>
    </table></div>
  </div>
</section>`

const script = `
let auditEntries = []
const json = (value) => JSON.stringify(value ?? null).replace(/,"/g, ', "').replace(/":/g, '": ')
const changeText = (e) => e.before !== undefined || e.after !== undefined ? json(e.before) + ' → ' + json(e.after) : ''

function renderAudit() {
  const needle = $('auditFilter').value.trim().toLowerCase()
  const changesOnly = $('auditChanges').checked
  const shown = auditEntries.filter((e) => !(changesOnly && e.action.startsWith('GET '))).filter((e) => !needle || [e.admin, e.action, actionText(e), e.target].join(' ').toLowerCase().includes(needle))
  $('auditCount').textContent = needle ? count(shown.length) + ' of ' + count(auditEntries.length) : plural(auditEntries.length, 'entry', 'entries')
  if (!shown.length) return showState($('audit'), 5, auditEntries.length ? 'No entry matches “' + needle + '”.' : 'The audit log is empty.')
  showRows($('audit'), shown.map((e) => {
    const action = actionCell(e)
    if (e.target && !e.action.includes(e.target)) action.append(el('span', { className: 'sub mono', textContent: e.target }))
    return el('tr', {}, cell(when(e.at), 'nowrap'), cell(e.admin || 'Not signed in', 'opt'), action, cell(changeText(e), 'mono change opt'), cell(e.status >= 400 ? e.status + ' · Refused' : String(e.status), 'num nowrap'))
  }))
}

async function loadAudit() {
  showLoading($('audit'), 5)
  try {
    ;({ entries: auditEntries } = await api('/audit?limit=' + $('auditLimit').value))
    renderAudit()
  } catch (error) { showError($('audit'), 5, 'the audit log', error, loadAudit) }
}

$('auditFilter').addEventListener('input', debounced(renderAudit, 150))
$('auditLimit').onchange = loadAudit
$('auditChanges').onchange = renderAudit
SECTIONS.audit = { show: loadAudit }
`

export const auditSection = { markup, script }
