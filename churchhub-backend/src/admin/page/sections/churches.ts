import { icon } from '../icons'

/** Churches: every church on the service, searchable, a page at a time, with a detail pane. */
const markup = `
<section class="section" id="section-churches" hidden>
  <div class="split">
    <div class="panel">
      <div class="toolbar">
        <label class="search">${icon('search')}<input id="churchSearch" type="search" maxlength="100" placeholder="Name, place, id or a user’s email" aria-label="Search churches"></label>
        <span class="hint" id="churchCount" role="status"></span>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Church</th><th class="opt">Place</th><th class="num">Users</th><th class="num opt">Devices</th><th class="opt">Last change</th></tr></thead>
        <tbody id="churchRows"></tbody>
      </table></div>
      <div class="list-foot" id="churchFoot" hidden><button type="button" class="btn" id="churchMore">Load more</button></div>
    </div>
    <aside class="panel detail is-empty" id="churchDetail" aria-label="Church">
      <p class="hint" id="churchEmpty">Pick a church to see its details.</p>
      <div class="detail" id="churchBody" hidden>
        <h2 id="churchName"></h2>
        <dl class="facts" id="churchFacts"></dl>
      </div>
    </aside>
  </div>
</section>`

const script = `
let churches = [], churchCursor = null, churchLoad = 0, openChurchId = null
const place = (c) => [c.city, c.country].filter(Boolean).join(', ')
const seconds = (s) => when(s * 1000)

function churchRow(c) {
  const row = openableRow(c.name, c.slug ? '/' + c.slug : c.churchId, [
    cell(place(c) || '—', 'opt'), cell(count(c.userCount), 'num'), cell(count(c.deviceCount), 'num opt'), cell(seconds(c.updatedAt), 'nowrap opt'),
  ], () => openChurch(c, row), c.churchId === openChurchId)
  return row
}

function openChurch(c, row) {
  openChurchId = c.churchId
  markSelected($('churchRows'), row)
  $('churchEmpty').hidden = true; $('churchBody').hidden = false
  $('churchName').textContent = c.name
  const facts = [
    ['Place', place(c) || '—'], ['Page', c.slug ? '/' + c.slug : 'Not named yet'], ['Users', count(c.userCount)],
    ['Devices', count(c.deviceCount)], ['Opens as', c.userName || 'No active super admin'],
    ['Created', seconds(c.createdAt)], ['Last change', seconds(c.updatedAt)], ['Church id', c.churchId],
  ]
  $('churchFacts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v, className: k === 'Church id' ? 'mono' : '' })]))
  revealDetail($('churchDetail'))
}

/** The detail pane shows only a church the list still has. */
function closeStaleChurch() {
  if (!openChurchId || churches.some((c) => c.churchId === openChurchId)) return
  openChurchId = null
  $('churchEmpty').hidden = false; $('churchBody').hidden = true; $('churchDetail').classList.add('is-empty')
}

function renderChurches() {
  const query = $('churchSearch').value.trim()
  closeStaleChurch()
  $('churchFoot').hidden = !churchCursor
  $('churchMore').textContent = query ? 'Search further' : 'Load more'
  $('churchCount').textContent = churches.length ? plural(churches.length, 'church', 'churches') + (churchCursor ? ' so far' : '') : ''
  if (churches.length) return showRows($('churchRows'), churches.map(churchRow))
  const text = query ? (churchCursor ? 'No match yet among the churches searched so far.' : 'No church matches “' + query + '”.') : 'No churches on the service yet.'
  showState($('churchRows'), 5, text)
}

async function loadChurches(more = false) {
  const load = ++churchLoad
  const query = $('churchSearch').value.trim()
  if (!more) { churches = []; churchCursor = null; showLoading($('churchRows'), 5) }
  $('churchMore').disabled = true
  try {
    const params = new URLSearchParams({ query })
    if (more && churchCursor) params.set('cursor', churchCursor)
    const page = await api('/directory/churches?' + params)
    if (load !== churchLoad) return
    churches = churches.concat(page.churches); churchCursor = page.nextCursor
    renderChurches()
  } catch (error) {
    if (load !== churchLoad || error instanceof SignedOut) return
    if (more) $('churchCount').textContent = 'Couldn’t load more: ' + error.message
    else showError($('churchRows'), 5, 'the churches', error, () => loadChurches())
  } finally { $('churchMore').disabled = false }
}

$('churchSearch').addEventListener('input', debounced(() => loadChurches()))
$('churchMore').onclick = () => loadChurches(true)
SECTIONS.churches = { show: () => loadChurches() }
`

export const churchesSection = { markup, script }
