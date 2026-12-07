/**
 * Library curation: the queue of songs churches sent to the Church Hub
 * Library, reviewed one at a time (approve, merge, reject), and the
 * featured sources every app is offered.
 */
const markup = `
<section class="section" id="section-curation" hidden>
  <div class="segmented" role="group" aria-label="Curation view">
    <button type="button" id="queueTab" aria-pressed="true">Submissions</button>
    <button type="button" id="featuredTab" aria-pressed="false">Featured sources</button>
  </div>
  <div class="split" id="queueView">
    <div class="panel">
      <p class="intro">Songs churches sent to the Church Hub Library, oldest first. Approve one as a new song, merge it into a song the library has, or reject it.</p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Song</th><th class="opt">Church</th><th class="opt">Sent</th><th>Possible duplicate</th></tr></thead>
        <tbody id="submissions"></tbody>
      </table></div>
    </div>
    <aside class="panel detail is-empty" id="reviewPanel" aria-label="Review">
      <p class="hint" id="reviewEmpty">Pick a song to review it.</p>
      <div class="detail" id="reviewBody" hidden>
        <div><h2 id="rTitle" tabindex="-1"></h2><p class="hint" id="rMeta"></p><p class="message" id="reviewMessage" role="status"></p></div>
        <p class="note" id="rNote" hidden></p>
        <div class="lyrics" id="rSlides" tabindex="0" role="region" aria-label="Lyrics"></div>
        <div class="actions"><button type="button" class="btn primary" id="approve">Approve as a new song</button></div>
        <div class="block" id="rMatchesBlock" hidden><h3>Possible duplicates</h3><ul class="plain" id="rMatches"></ul></div>
        <div class="block">
          <h3>Merge into a library song</h3>
          <input id="mergeSearch" class="wide" type="search" placeholder="Search the library by title" aria-label="Search the library by title">
          <ul class="plain" id="mergeResults"></ul>
        </div>
        <div class="block">
          <h3>Reject</h3>
          <div class="actions"><input id="rejectReason" class="grow" maxlength="1000" placeholder="Reason (optional, kept for the record)" aria-label="Reason for rejecting"><button type="button" class="btn outline" id="reject">Reject</button></div>
        </div>
      </div>
    </aside>
  </div>
  <div class="split" id="featuredView" hidden>
    <div class="panel">
      <p class="intro">The song sources every Church Hub app offers, in this order. Changes reach the apps once you save.</p>
      <ol class="sources" id="featured"></ol>
      <div class="list-foot"><button type="button" class="btn primary" id="saveFeatured" disabled>Save list</button><span class="hint" id="featuredDirty" hidden>Not saved yet</span></div>
      <p class="message" id="featuredMessage" role="status"></p>
    </div>
    <aside class="panel detail" id="featuredPanel" aria-labelledby="addSourceTitle">
      <div><h2 id="addSourceTitle">Add a source</h2><p class="hint">A library Church Hub publishes, not a church’s own. It must be published before the list can be saved.</p></div>
      <label class="field"><span>Library id</span><input id="fSourceId" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Name the apps show</span><input id="fName" autocomplete="off"></label>
      <label class="field"><span>Category its songs go in</span><input id="fCategory" autocomplete="off"></label>
      <div class="actions"><button type="button" class="btn" id="addFeatured" disabled>Add to the list</button></div>
    </aside>
  </div>
</section>`

const queueScript = `
let submissions = [], reviewing = null
const duplicateText = (s) => s.matches[0] ? s.matches[0].title + (s.matches[0].sameLyrics ? ' (same lyrics)' : ' (same title)') : '—'

async function loadSubmissions() {
  showLoading($('submissions'), 4)
  try {
    ;({ submissions } = await api('/library/submissions'))
    renderSubmissions()
  } catch (error) { showError($('submissions'), 4, 'the queue', error, loadSubmissions) }
}

function renderSubmissions() {
  if (!submissions.length) return showState($('submissions'), 4, 'No songs are waiting. New ones appear here when a church sends them.')
  showRows($('submissions'), submissions.map((s) => openableRow(s.title, '', [cell(s.churchName || '—', 'opt'), cell(when(s.submittedAt), 'nowrap opt'), cell(duplicateText(s))], () => openSubmission(s.id, true), reviewing === s.id)))
}

function mergeItem(song, note, primary = false) {
  const name = el('span', { className: 'grow', textContent: song.title })
  if (note) name.append(el('span', { className: 'sub', textContent: note }))
  return el('li', {}, name, button('Merge into', () => decide({ decision: 'merged', librarySongId: song.id }, 'Merged into “' + song.title + '”'), primary ? 'btn primary' : 'btn outline'))
}

function openSubmission(id, reveal) {
  const s = submissions.find((candidate) => candidate.id === id)
  reviewing = s ? s.id : null
  $('reviewEmpty').hidden = Boolean(s); $('reviewBody').hidden = !s
  $('reviewPanel').classList.toggle('is-empty', !s)
  renderSubmissions()
  if (!s) return
  $('rTitle').textContent = s.title
  $('rMeta').textContent = 'Sent ' + when(s.submittedAt) + (s.churchName ? ' by ' + s.churchName : '') + (s.batchSize > 1 ? ' · one of ' + s.batchSize + ' songs sent together' : '')
  $('rNote').textContent = s.note || ''; $('rNote').hidden = !s.note
  $('rSlides').replaceChildren(...s.slides.flatMap((slide) => {
    const text = el('p', { textContent: slide.text })
    return slide.label ? [el('p', { className: 'label', textContent: slide.label }), text] : [text]
  }))
  // The same lyrics are most likely the same song: merging, not approving, is the main action.
  const duplicate = s.matches.some((m) => m.sameLyrics)
  $('approve').className = duplicate ? 'btn' : 'btn primary'
  $('rMatches').replaceChildren(...s.matches.map((m) => mergeItem(m, m.sameLyrics ? 'same lyrics' : 'same title', m.sameLyrics)))
  $('rMatchesBlock').hidden = s.matches.length === 0
  $('mergeSearch').value = ''; $('mergeResults').replaceChildren(); $('rejectReason').value = ''; $('reviewMessage').textContent = ''
  if (reveal) revealDetail($('reviewPanel'))
}

async function decide(body, done) {
  const buttons = $('reviewBody').querySelectorAll('button')
  buttons.forEach((b) => { b.disabled = true })
  $('reviewMessage').textContent = body.decision === 'rejected' ? 'Rejecting…' : 'Publishing…'
  try {
    await api('/library/submissions/' + reviewing + '/decision', { method: 'POST', body: JSON.stringify(body) })
    const next = submissions[submissions.findIndex((s) => s.id === reviewing) + 1]
    ;({ submissions } = await api('/library/submissions'))
    openSubmission(next?.id ?? submissions[0]?.id, false)
    $('reviewMessage').textContent = done + (reviewing ? '. Now reviewing “' + $('rTitle').textContent + '”.' : '. The queue is empty.')
    if (reviewing) $('rTitle').focus(); else $('reviewEmpty').textContent = done + '. No more songs are waiting.'
  } catch (error) { $('reviewMessage').textContent = error.message }
  finally { buttons.forEach((b) => { b.disabled = false }) }
}

$('mergeSearch').addEventListener('input', debounced(async () => {
  const query = $('mergeSearch').value.trim()
  if (query.length < 2) return $('mergeResults').replaceChildren()
  try {
    const { songs } = await api('/library/songs?q=' + encodeURIComponent(query))
    $('mergeResults').replaceChildren(...(songs.length ? songs.map((song) => mergeItem(song, '')) : [el('li', { className: 'hint', textContent: 'No library song has this title.' })]))
  } catch (error) { if (!(error instanceof SignedOut)) $('mergeResults').replaceChildren(el('li', { className: 'hint', textContent: error.message })) }
}, 250))
$('approve').onclick = () => {
  if (!confirm('Publish “' + $('rTitle').textContent + '” as a new song in the Church Hub Library?')) return
  decide({ decision: 'approved' }, 'Published as a new song')
}
$('reject').onclick = () => {
  if (!confirm('Reject “' + $('rTitle').textContent + '”? Nothing is published.')) return
  decide({ decision: 'rejected', reason: $('rejectReason').value.trim() || null }, 'Rejected')
}
`

const featuredScript = `
let featured = [], featuredUnsaved = false
const SOURCE_ID = /^[A-Za-z0-9_-]{1,128}$/

function iconButton(name, label, disabled, onclick) {
  const b = el('button', { type: 'button', className: 'btn icon', disabled, onclick }, icon(name))
  b.setAttribute('aria-label', label); b.title = label
  return b
}

function renderFeatured(dirty) {
  featuredUnsaved = dirty
  $('featuredDirty').hidden = !dirty; $('saveFeatured').disabled = !dirty
  if (!featured.length) return $('featured').replaceChildren(el('li', { className: 'hint', textContent: 'No featured sources yet. Add one on the right.' }))
  $('featured').replaceChildren(...featured.map((source, index) => {
    const move = (by) => { const [item] = featured.splice(index, 1); featured.splice(index + by, 0, item); renderFeatured(true) }
    const text = el('span', { className: 'grow' }, el('span', { className: 'row-title', textContent: source.name }),
      el('span', { className: 'sub', textContent: source.sourceId + ' · ' + source.categoryName }))
    return el('li', {}, text,
      iconButton('up', 'Move ' + source.name + ' up', index === 0, () => move(-1)),
      iconButton('down', 'Move ' + source.name + ' down', index === featured.length - 1, () => move(1)),
      iconButton('close', 'Remove ' + source.name, false, () => { featured.splice(index, 1); renderFeatured(true) }))
  }))
}

async function loadFeatured() {
  if (featuredUnsaved) return
  $('featuredMessage').textContent = ''
  $('featured').replaceChildren(...[1, 2, 3].map(() => el('li', {}, el('span', { className: 'skeleton' }))))
  try {
    ;({ sources: featured } = await api('/library/featured'))
    renderFeatured(false)
  } catch (error) {
    if (error instanceof SignedOut) return
    $('featured').replaceChildren(el('li', { className: 'hint' }, 'Couldn’t load the featured sources: ' + error.message, button('Try again', loadFeatured)))
  }
}

const FIELDS = ['fSourceId', 'fName', 'fCategory']
function draftIsValid() {
  const id = $('fSourceId').value.trim()
  return SOURCE_ID.test(id) && $('fName').value.trim() !== '' && $('fCategory').value.trim() !== '' && !featured.some((s) => s.sourceId === id)
}
for (const id of FIELDS) $(id).oninput = () => { $('addFeatured').disabled = !draftIsValid() }
$('addFeatured').onclick = () => {
  featured.push({ sourceId: $('fSourceId').value.trim(), name: $('fName').value.trim(), categoryName: $('fCategory').value.trim(), description: null, homepage: null, license: null })
  for (const id of FIELDS) $(id).value = ''
  $('addFeatured').disabled = true; renderFeatured(true)
}
$('saveFeatured').onclick = async () => {
  $('featuredMessage').textContent = 'Saving…'
  try {
    ;({ sources: featured } = await api('/library/featured', { method: 'PUT', body: JSON.stringify({ sources: featured }) }))
    renderFeatured(false); $('featuredMessage').textContent = 'Saved. Apps see it within a minute.'
  } catch (error) { $('featuredMessage').textContent = error.message }
}
`

const switchScript = `
function showCuration(view) {
  $('queueTab').setAttribute('aria-pressed', String(view === 'queue')); $('featuredTab').setAttribute('aria-pressed', String(view === 'featured'))
  $('queueView').hidden = view !== 'queue'; $('featuredView').hidden = view !== 'featured'
  return view === 'queue' ? loadSubmissions() : loadFeatured()
}
$('queueTab').onclick = () => showCuration('queue')
$('featuredTab').onclick = () => showCuration('featured')
SECTIONS.curation = { show: () => showCuration($('featuredView').hidden ? 'queue' : 'featured') }
// The overview's "Featured sources" opens the section on that view (show() then loads it).
$('statFeatured').closest('a').addEventListener('click', () => { $('queueView').hidden = true; $('featuredView').hidden = false })
window.addEventListener('beforeunload', (event) => { if (featuredUnsaved) event.preventDefault() })
`

export const curationSection = { markup, script: queueScript + featuredScript + switchScript }
