import { icon } from '../icons'

/** Churches: every church on the service, searchable, a page at a time, with a detail pane. */
const markup = `
<section class="section" id="section-churches" hidden>
  <div class="split">
    <div class="panel">
      <div class="toolbar">
        <label class="search">${icon('search')}<input id="churchSearch" type="search" maxlength="100" data-t-placeholder="churches.search" data-t-aria-label="churches.searchLabel"></label>
        <span class="hint" id="churchCount" role="status"></span>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th data-t="churches.columns.church"></th><th class="opt" data-t="churches.columns.place"></th><th class="num" data-t="churches.columns.users"></th><th class="num opt" data-t="churches.columns.devices"></th><th class="opt" data-t="churches.columns.lastChange"></th></tr></thead>
        <tbody id="churchRows"></tbody>
      </table></div>
      <div class="list-foot" id="churchFoot" hidden><button type="button" class="btn" id="churchMore" data-t="common.loadMore"></button></div>
    </div>
    <aside class="panel detail is-empty" id="churchDetail" data-t-aria-label="churches.detailLabel">
      <p class="hint" id="churchEmpty" data-t="churches.pick"></p>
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
    ['place', place(c) || '—'], ['page', c.slug ? '/' + c.slug : t('churches.notNamed')], ['users', count(c.userCount)],
    ['devices', count(c.deviceCount)], ['opensAs', c.userName || t('churches.noSuperAdmin')],
    ['created', seconds(c.createdAt)], ['lastChange', seconds(c.updatedAt)], ['id', c.churchId],
  ]
  $('churchFacts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { textContent: t('churches.facts.' + k) }), el('dd', { textContent: v, className: k === 'id' ? 'mono' : '' })]))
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
  $('churchMore').textContent = query ? t('churches.searchFurther') : t('common.loadMore')
  $('churchCount').textContent = churches.length ? soFar(tn('churches.count', churches.length), churchCursor) : ''
  if (churches.length) return showRows($('churchRows'), churches.map(churchRow))
  const text = query ? (churchCursor ? t('churches.noMatchYet') : t('churches.noMatch', { query })) : t('churches.none')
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
    if (more) $('churchCount').textContent = t('common.loadMoreFailed', { error: error.message })
    else showError($('churchRows'), 5, 'churches.loadFailed', error, () => loadChurches())
  } finally { $('churchMore').disabled = false }
}

$('churchSearch').addEventListener('input', debounced(() => loadChurches()))
$('churchMore').onclick = () => loadChurches(true)
SECTIONS.churches = { show: () => loadChurches() }
`

export const churchesSection = { markup, script }
