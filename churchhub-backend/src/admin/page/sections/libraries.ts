/** Shared libraries: every published song library, listed or not, a page at a time. */
const markup = `
<section class="section" id="section-libraries" hidden>
  <div class="panel">
    <div class="toolbar">
      <p class="intro" data-t="libraries.intro"></p>
      <span class="hint" id="libraryCount" role="status"></span>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th data-t="libraries.columns.library"></th><th class="opt" data-t="libraries.columns.sharedBy"></th><th class="num" data-t="libraries.columns.songs"></th><th data-t="libraries.columns.catalog"></th><th class="opt" data-t="libraries.columns.updated"></th></tr></thead>
      <tbody id="libraryRows"></tbody>
    </table></div>
    <div class="list-foot" id="libraryFoot" hidden><button type="button" class="btn" id="libraryMore" data-t="common.loadMore"></button></div>
  </div>
</section>`

const script = `
let libraries = [], libraryCursor = null

function libraryRow(l) {
  const name = el('td', {}, el('span', { className: 'row-title', textContent: l.name }), el('span', { className: 'sub mono', textContent: l.sourceId }))
  return el('tr', {}, name,
    cell(l.churchName || (l.churchId ? t('libraries.aChurch') : 'Church Hub'), 'opt'), cell(count(l.songCount), 'num'),
    cell(l.listed ? t('libraries.listed') : t('libraries.unlisted')), cell(l.updatedAt ? day(Date.parse(l.updatedAt)) : '—', 'nowrap opt'))
}

async function loadLibraries(more = false) {
  if (!more) { libraries = []; libraryCursor = null; showLoading($('libraryRows'), 5) }
  $('libraryMore').disabled = true
  try {
    const page = await api('/directory/libraries' + (more && libraryCursor ? '?cursor=' + encodeURIComponent(libraryCursor) : ''))
    libraries = libraries.concat(page.libraries); libraryCursor = page.nextCursor
    $('libraryFoot').hidden = !libraryCursor
    $('libraryCount').textContent = libraries.length ? soFar(tn('libraries.count', libraries.length), libraryCursor) : ''
    if (!libraries.length) return showState($('libraryRows'), 5, t('libraries.none'))
    showRows($('libraryRows'), libraries.map(libraryRow))
  } catch (error) {
    if (error instanceof SignedOut) return
    if (more) $('libraryCount').textContent = t('common.loadMoreFailed', { error: error.message })
    else showError($('libraryRows'), 5, 'libraries.loadFailed', error, () => loadLibraries())
  } finally { $('libraryMore').disabled = false }
}

$('libraryMore').onclick = () => loadLibraries(true)
SECTIONS.libraries = { show: () => loadLibraries() }
`

export const librariesSection = { markup, script }
