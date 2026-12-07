/**
 * The admin page's Church Hub Library tabs (adminPage puts them in): the
 * queue of songs churches sent, reviewed one at a time (approve, merge,
 * reject), and the featured sources every app is offered. Like the rest of
 * the page, every value from the API is written with textContent.
 */

export const libraryStyles = `
.note{margin:0 0 8px;padding:8px 10px;border-radius:8px;background:var(--field);color:var(--label);white-space:pre-line}
.lyrics{max-height:280px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px}
.lyrics p{margin:0 0 8px;white-space:pre-line;color:var(--fg)}
.lyrics .label{margin:0;color:var(--hint);font-size:12px;line-height:16px}
h3{margin:12px 0 4px;font-size:14px;line-height:20px;font-weight:600;color:var(--fg)}
ul.plain,ol.sources{list-style:none;margin:0;padding:0}
ul.plain li,ol.sources li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}
ol.sources li{padding:8px 0}
.grow{min-width:0;flex:1;overflow-wrap:anywhere}
.field{display:grid;gap:4px;margin:8px 0}
.icon{width:32px;padding:0}
.wide{width:100%}
`

export const libraryViews = `
    <div id="libraryView" hidden>
      <p class="hint">Songs churches sent to the Church Hub Library, oldest first. Approve one as a new song, merge it into a song the library has, or reject it.</p>
      <div class="scroll"><table><thead><tr><th>Song</th><th>Church</th><th>Sent</th><th>Possible duplicate</th></tr></thead><tbody id="submissions"></tbody></table></div>
      <p class="hint gap-top" id="queueEmpty" hidden>No songs are waiting.</p>
    </div>
    <div id="featuredView" hidden>
      <p class="hint">The song sources every Church Hub app offers, in this order. Changes reach the apps once you save.</p>
      <ol class="sources" id="featured"></ol>
      <p class="hint gap-top" id="featuredEmpty" hidden>No featured sources yet.</p>
      <div class="row gap-top"><button type="button" class="primary" id="saveFeatured">Save list</button><span class="hint" id="featuredDirty" hidden>Not saved yet</span></div>
      <p class="hint message" id="featuredMessage" role="status"></p>
    </div>`

export const libraryPanels = `
  <section id="reviewPanel" hidden>
    <p class="hint" id="reviewEmpty">Pick a song to review it.</p>
    <div id="reviewBody" hidden>
      <h2 id="rTitle"></h2>
      <p class="hint" id="rMeta"></p>
      <p class="note" id="rNote" hidden></p>
      <div class="lyrics" id="rSlides" tabindex="0" role="region" aria-label="Lyrics"></div>
      <div class="row"><button type="button" class="primary" id="approve">Approve as a new song</button></div>
      <div id="rMatchesBlock" hidden><h3>Possible duplicates</h3><ul class="plain" id="rMatches"></ul></div>
      <h3>Merge into a library song</h3>
      <input id="mergeSearch" class="wide" type="search" placeholder="Search the library by title" aria-label="Search the library by title">
      <ul class="plain" id="mergeResults"></ul>
      <h3>Reject</h3>
      <div class="row"><input id="rejectReason" class="grow" maxlength="1000" placeholder="Reason (optional, kept for the record)" aria-label="Reason for rejecting"><button type="button" id="reject">Reject</button></div>
      <p class="hint message" id="reviewMessage" role="status"></p>
    </div>
  </section>
  <section id="featuredPanel" hidden>
    <h2>Add a source</h2>
    <p class="hint">A library Church Hub publishes, not a church’s own. It must be published before the list can be saved.</p>
    <label class="field"><span class="hint">Library id</span><input id="fSourceId" autocomplete="off"></label>
    <label class="field"><span class="hint">Name the apps show</span><input id="fName" autocomplete="off"></label>
    <label class="field"><span class="hint">Category its songs go in</span><input id="fCategory" autocomplete="off"></label>
    <div class="row"><button type="button" id="addFeatured" disabled>Add to the list</button></div>
  </section>`

export const libraryScript = `
let submissions = [], reviewing = null, featured = []
const SOURCE_ID = /^[A-Za-z0-9_-]{1,128}$/

function duplicateText(submission) {
  const match = submission.matches[0]
  if (!match) return ''
  return match.title + (match.sameLyrics ? ' (same lyrics)' : ' (same title)')
}

async function loadSubmissions() {
  ;({ submissions } = await api('/library/submissions'))
  $('submissions').replaceChildren(...submissions.map((s) => {
    const tr = document.createElement('tr'); tr.tabIndex = 0
    tr.setAttribute('aria-selected', String(reviewing === s.id))
    tr.append(cell(s.title), cell(s.churchName || ''), cell(when(s.submittedAt)), cell(duplicateText(s)))
    tr.addEventListener('click', () => openSubmission(s.id))
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') openSubmission(s.id) })
    return tr
  }))
  $('queueEmpty').hidden = submissions.length > 0
}

function mergeItem(song, note) {
  const li = document.createElement('li')
  const name = document.createElement('span'); name.className = 'grow'; name.textContent = song.title
  if (note) { const hint = document.createElement('span'); hint.className = 'hint'; hint.textContent = ' ' + note; name.append(hint) }
  const merge = document.createElement('button'); merge.type = 'button'; merge.className = 'outline'; merge.textContent = 'Merge into'
  merge.onclick = () => decide({ decision: 'merged', librarySongId: song.id }, 'Merged into “' + song.title + '”')
  li.append(name, merge); return li
}

function openSubmission(id) {
  const s = submissions.find((candidate) => candidate.id === id)
  reviewing = s ? s.id : null
  $('reviewEmpty').hidden = Boolean(s); $('reviewBody').hidden = !s
  $('submissions').querySelectorAll('tr').forEach((tr, index) => tr.setAttribute('aria-selected', String(submissions[index]?.id === reviewing)))
  if (!s) return
  $('rTitle').textContent = s.title
  $('rMeta').textContent = 'Sent ' + when(s.submittedAt) + (s.churchName ? ' by ' + s.churchName : '') + (s.batchSize > 1 ? ' · one of ' + s.batchSize + ' songs sent together' : '')
  $('rNote').textContent = s.note || ''; $('rNote').hidden = !s.note
  $('rSlides').replaceChildren(...s.slides.flatMap((slide) => {
    const text = document.createElement('p'); text.textContent = slide.text
    if (!slide.label) return [text]
    const label = document.createElement('p'); label.className = 'label'; label.textContent = slide.label
    return [label, text]
  }))
  $('rMatches').replaceChildren(...s.matches.map((m) => mergeItem(m, m.sameLyrics ? 'same lyrics' : 'same title')))
  $('rMatchesBlock').hidden = s.matches.length === 0
  $('mergeSearch').value = ''; $('mergeResults').replaceChildren(); $('rejectReason').value = ''; $('reviewMessage').textContent = ''
}

async function decide(body, done) {
  const buttons = $('reviewBody').querySelectorAll('button')
  buttons.forEach((button) => { button.disabled = true })
  $('reviewMessage').textContent = body.decision === 'rejected' ? 'Rejecting…' : 'Publishing…'
  try {
    await api('/library/submissions/' + reviewing + '/decision', { method: 'POST', body: JSON.stringify(body) })
    const next = submissions[submissions.findIndex((s) => s.id === reviewing) + 1]
    await loadSubmissions(); openSubmission(next?.id ?? submissions[0]?.id)
    $('reviewMessage').textContent = done
  } catch (error) { $('reviewMessage').textContent = error.message }
  finally { buttons.forEach((button) => { button.disabled = false }) }
}

let mergeTimer
$('mergeSearch').oninput = () => {
  clearTimeout(mergeTimer)
  const query = $('mergeSearch').value.trim()
  if (query.length < 2) { $('mergeResults').replaceChildren(); return }
  mergeTimer = setTimeout(async () => {
    const { songs } = await api('/library/songs?q=' + encodeURIComponent(query))
    $('mergeResults').replaceChildren(...(songs.length ? songs.map((song) => mergeItem(song, '')) : [Object.assign(document.createElement('li'), { className: 'hint', textContent: 'No library song has this title.' })]))
  }, 250)
}
$('approve').onclick = () => decide({ decision: 'approved' }, 'Published as a new song')
$('reject').onclick = () => {
  if (!confirm('Reject “' + $('rTitle').textContent + '”? Nothing is published.')) return
  decide({ decision: 'rejected', reason: $('rejectReason').value.trim() || null }, 'Rejected')
}

function renderFeatured(dirty) {
  $('featured').replaceChildren(...featured.map((source, index) => {
    const li = document.createElement('li')
    const text = document.createElement('span'); text.className = 'grow'
    const name = document.createElement('span'); name.textContent = source.name
    const meta = document.createElement('div'); meta.className = 'hint'; meta.textContent = source.sourceId + ' · ' + source.categoryName
    text.append(name, meta)
    const button = (label, aria, disabled, onclick) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'icon'; b.textContent = label
      b.setAttribute('aria-label', aria); b.disabled = disabled; b.onclick = onclick; return b
    }
    const move = (by) => { const [item] = featured.splice(index, 1); featured.splice(index + by, 0, item); renderFeatured(true) }
    li.append(text,
      button('↑', 'Move ' + source.name + ' up', index === 0, () => move(-1)),
      button('↓', 'Move ' + source.name + ' down', index === featured.length - 1, () => move(1)),
      button('×', 'Remove ' + source.name, false, () => { featured.splice(index, 1); renderFeatured(true) }))
    return li
  }))
  $('featuredEmpty').hidden = featured.length > 0
  $('featuredDirty').hidden = !dirty
}

async function loadFeatured() {
  ;({ sources: featured } = await api('/library/featured'))
  renderFeatured(false); $('featuredMessage').textContent = ''
}

function draftIsValid() {
  const id = $('fSourceId').value.trim()
  return SOURCE_ID.test(id) && $('fName').value.trim() !== '' && $('fCategory').value.trim() !== '' && !featured.some((s) => s.sourceId === id)
}
for (const id of ['fSourceId', 'fName', 'fCategory']) $(id).oninput = () => { $('addFeatured').disabled = !draftIsValid() }
$('addFeatured').onclick = () => {
  featured.push({ sourceId: $('fSourceId').value.trim(), name: $('fName').value.trim(), categoryName: $('fCategory').value.trim(), description: null, homepage: null, license: null })
  for (const id of ['fSourceId', 'fName', 'fCategory']) $(id).value = ''
  $('addFeatured').disabled = true; renderFeatured(true)
}
$('saveFeatured').onclick = async () => {
  $('featuredMessage').textContent = ''
  try {
    ;({ sources: featured } = await api('/library/featured', { method: 'PUT', body: JSON.stringify({ sources: featured }) }))
    renderFeatured(false); $('featuredMessage').textContent = 'Saved. Apps see it within a minute.'
  } catch (error) { $('featuredMessage').textContent = error.message }
}
`
