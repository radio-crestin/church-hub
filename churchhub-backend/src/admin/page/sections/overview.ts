/** Overview: the service's counts, each a way into its section, and the newest audit entries. */
const stat = (id: string, href: string, label: string) =>
  `<a class="stat" href="${href}"><span class="stat-label" data-t="overview.${label}"></span><span class="stat-value" id="${id}">–</span></a>`

const markup = `
<section class="section" id="section-overview" hidden>
  <div class="stats">
    ${stat('statChurches', '#churches', 'churches')}
    ${stat('statAccounts', '#backups', 'accounts')}
    ${stat('statWaiting', '#curation', 'waiting')}
    ${stat('statFeatured', '#curation', 'featured')}
    ${stat('statStorage', '#storage', 'storage')}
  </div>
  <div class="panel">
    <div class="panel-head"><h2 data-t="overview.recent"></h2><a class="text-link" href="#audit" data-t="overview.openAudit"></a></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th data-t="audit.columns.when"></th><th class="opt" data-t="audit.columns.admin"></th><th data-t="audit.columns.action"></th><th class="num opt" data-t="audit.columns.status"></th></tr></thead>
      <tbody id="overviewAudit"></tbody>
    </table></div>
  </div>
</section>`

const script = `
const STATS = ['statChurches', 'statAccounts', 'statWaiting', 'statFeatured', 'statStorage']

async function loadOverview() {
  for (const id of STATS) $(id).replaceChildren(el('span', { className: 'skeleton' }))
  showLoading($('overviewAudit'), 4)
  try {
    const o = await api('/directory/overview')
    const values = [count(o.churches.count) + (o.churches.more ? '+' : ''), count(o.accounts), count(o.submissionsWaiting), count(o.featuredSources), count(o.storageRequests)]
    STATS.forEach((id, index) => { $(id).textContent = values[index] })
    if (!o.recentAudit.length) return showState($('overviewAudit'), 4, t('overview.empty'))
    showRows($('overviewAudit'), o.recentAudit.map((entry) => el('tr', {},
      cell(when(entry.at), 'nowrap'), cell(entry.admin || t('common.notSignedIn'), 'opt'), actionCell(entry), cell(String(entry.status), 'num opt'))))
  } catch (error) {
    for (const id of STATS) $(id).textContent = '–'
    showError($('overviewAudit'), 4, 'overview.loadFailed', error, loadOverview)
  }
}
SECTIONS.overview = { show: loadOverview }
`

export const overviewSection = { markup, script }
