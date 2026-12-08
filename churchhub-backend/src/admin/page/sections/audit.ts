import { icon } from '../icons'

/** Audit log: the newest entries (100, 200 or 500), filtered in the page by admin, action or target. */
const markup = `
<section class="section" id="section-audit" hidden>
  <div class="panel">
    <div class="toolbar">
      <label class="search">${icon('search')}<input id="auditFilter" type="search" data-t-placeholder="audit.filter" data-t-aria-label="audit.filterLabel"></label>
      <label class="field-inline"><span class="hint" data-t="audit.show"></span><select id="auditLimit">${[100, 200, 500].map((n) => `<option value="${n}"></option>`).join('')}</select></label>
      <label class="field-inline"><input type="checkbox" id="auditChanges"><span data-t="audit.changesOnly"></span></label>
      <span class="hint" id="auditCount" role="status"></span>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th data-t="audit.columns.when"></th><th class="opt" data-t="audit.columns.admin"></th><th data-t="audit.columns.action"></th><th class="opt" data-t="audit.columns.change"></th><th class="num" data-t="audit.columns.status"></th></tr></thead>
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
  $('auditCount').textContent = needle ? t('audit.shownOf', { shown: count(shown.length), total: count(auditEntries.length) }) : tn('audit.count', auditEntries.length)
  if (!shown.length) return showState($('audit'), 5, auditEntries.length ? t('audit.noMatch', { query: needle }) : t('audit.empty'))
  showRows($('audit'), shown.map((e) => {
    const action = actionCell(e)
    if (e.target && !e.action.includes(e.target)) action.append(el('span', { className: 'sub mono', textContent: e.target }))
    return el('tr', {}, cell(when(e.at), 'nowrap'), cell(e.admin || t('common.notSignedIn'), 'opt'), action, cell(changeText(e), 'mono change opt'), cell(e.status >= 400 ? t('audit.refused', { status: e.status }) : String(e.status), 'num nowrap'))
  }))
}

async function loadAudit() {
  showLoading($('audit'), 5)
  try {
    ;({ entries: auditEntries } = await api('/audit?limit=' + $('auditLimit').value))
    renderAudit()
  } catch (error) { showError($('audit'), 5, 'audit.loadFailed', error, loadAudit) }
}

for (const option of $('auditLimit').options) option.textContent = t('audit.newest', { n: count(Number(option.value)) })
$('auditFilter').addEventListener('input', debounced(renderAudit, 150))
$('auditLimit').onchange = loadAudit
$('auditChanges').onchange = renderAudit
SECTIONS.audit = { show: loadAudit }
`

export const auditSection = { markup, script }
