/** Shared libraries: every published song library, listed or not, a page at a time. */
const markup = `
<section class="section" id="section-libraries" hidden>
  <div class="panel">
    <div class="toolbar">
      <p class="intro">Every song library churches and Church Hub publish. Unlisted ones are reached by their link only.</p>
      <span class="hint" id="libraryCount" role="status"></span>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Library</th><th class="opt">Shared by</th><th class="num">Songs</th><th>Catalog</th><th class="opt">Updated</th></tr></thead>
      <tbody id="libraryRows"></tbody>
    </table></div>
    <div class="list-foot" id="libraryFoot" hidden><button type="button" class="btn" id="libraryMore">Load more</button></div>
  </div>
</section>`

const script = `
let libraries = [], libraryCursor = null

function libraryRow(l) {
  const name = el('td', {}, el('span', { className: 'row-title', textContent: l.name }), el('span', { className: 'sub mono', textContent: l.sourceId }))
  return el('tr', {}, name,
    cell(l.churchName || (l.churchId ? 'A church' : 'Church Hub'), 'opt'), cell(count(l.songCount), 'num'),
    cell(l.listed ? 'Listed' : 'Unlisted'), cell(l.updatedAt ? day(Date.parse(l.updatedAt)) : '—', 'nowrap opt'))
}

async function loadLibraries(more = false) {
  if (!more) { libraries = []; libraryCursor = null; showLoading($('libraryRows'), 5) }
  $('libraryMore').disabled = true
  try {
    const page = await api('/directory/libraries' + (more && libraryCursor ? '?cursor=' + encodeURIComponent(libraryCursor) : ''))
    libraries = libraries.concat(page.libraries); libraryCursor = page.nextCursor
    $('libraryFoot').hidden = !libraryCursor
    $('libraryCount').textContent = libraries.length ? plural(libraries.length, 'library', 'libraries') + (libraryCursor ? ' so far' : '') : ''
    if (!libraries.length) return showState($('libraryRows'), 5, 'No shared libraries are published yet.')
    showRows($('libraryRows'), libraries.map(libraryRow))
  } catch (error) {
    if (error instanceof SignedOut) return
    if (more) $('libraryCount').textContent = 'Couldn’t load more: ' + error.message
    else showError($('libraryRows'), 5, 'the libraries', error, () => loadLibraries())
  } finally { $('libraryMore').disabled = false }
}

$('libraryMore').onclick = () => loadLibraries(true)
SECTIONS.libraries = { show: () => loadLibraries() }
`

export const librariesSection = { markup, script }
