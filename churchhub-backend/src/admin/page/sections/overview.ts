/** Overview: the service's counts, each a way into its section, and the newest audit entries. */
const stat = (id: string, href: string, label: string) =>
  `<a class="stat" href="${href}"><span class="stat-label">${label}</span><span class="stat-value" id="${id}">–</span></a>`

const markup = `
<section class="section" id="section-overview" hidden>
  <div class="stats">
    ${stat('statChurches', '#churches', 'Churches')}
    ${stat('statAccounts', '#backups', 'Cloud backup accounts')}
    ${stat('statWaiting', '#curation', 'Songs waiting for review')}
    ${stat('statFeatured', '#curation', 'Featured sources')}
  </div>
  <div class="panel">
    <div class="panel-head"><h2>Recent activity</h2><a class="text-link" href="#audit">Open the audit log</a></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>When</th><th class="opt">Admin</th><th>Action</th><th class="num opt">Status</th></tr></thead>
      <tbody id="overviewAudit"></tbody>
    </table></div>
  </div>
</section>`

const script = `
const STATS = ['statChurches', 'statAccounts', 'statWaiting', 'statFeatured']

async function loadOverview() {
  for (const id of STATS) $(id).replaceChildren(el('span', { className: 'skeleton' }))
  showLoading($('overviewAudit'), 4)
  try {
    const o = await api('/directory/overview')
    const values = [count(o.churches.count) + (o.churches.more ? '+' : ''), count(o.accounts), count(o.submissionsWaiting), count(o.featuredSources)]
    STATS.forEach((id, index) => { $(id).textContent = values[index] })
    if (!o.recentAudit.length) return showState($('overviewAudit'), 4, 'Nothing has happened in the panel yet.')
    showRows($('overviewAudit'), o.recentAudit.map((entry) => el('tr', {},
      cell(when(entry.at), 'nowrap'), cell(entry.admin || 'Not signed in', 'opt'), actionCell(entry), cell(String(entry.status), 'num opt'))))
  } catch (error) {
    for (const id of STATS) $(id).textContent = '–'
    showError($('overviewAudit'), 4, 'the overview', error, loadOverview)
  }
}
SECTIONS.overview = { show: loadOverview }
`

export const overviewSection = { markup, script }
