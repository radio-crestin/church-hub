/**
 * Library curation: the queue of songs churches sent to the Church Hub
 * Library, reviewed one at a time (approve, merge, reject), and the
 * featured sources every app is offered.
 */
const markup = `
<section class="section" id="section-curation" hidden>
  <div class="segmented" role="group" data-t-aria-label="curation.viewLabel">
    <button type="button" id="queueTab" aria-pressed="true" data-t="curation.submissions"></button>
    <button type="button" id="featuredTab" aria-pressed="false" data-t="curation.featured"></button>
  </div>
  <div class="split" id="queueView">
    <div class="panel">
      <p class="intro" data-t="curation.queueIntro"></p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th data-t="curation.columns.song"></th><th class="opt" data-t="curation.columns.church"></th><th class="opt" data-t="curation.columns.sent"></th><th data-t="curation.columns.duplicate"></th></tr></thead>
        <tbody id="submissions"></tbody>
      </table></div>
    </div>
    <aside class="panel detail is-empty" id="reviewPanel" data-t-aria-label="curation.reviewLabel">
      <p class="hint" id="reviewEmpty" data-t="curation.pick"></p>
      <div class="detail" id="reviewBody" hidden>
        <div><h2 id="rTitle" tabindex="-1"></h2><p class="hint" id="rMeta"></p><p class="message" id="reviewMessage" role="status"></p></div>
        <p class="note" id="rNote" hidden></p>
        <div class="lyrics" id="rSlides" tabindex="0" role="region" data-t-aria-label="curation.lyrics"></div>
        <div class="actions"><button type="button" class="btn primary" id="approve" data-t="curation.approve"></button></div>
        <div class="block" id="rMatchesBlock" hidden><h3 data-t="curation.duplicates"></h3><ul class="plain" id="rMatches"></ul></div>
        <div class="block">
          <h3 data-t="curation.mergeHeading"></h3>
          <input id="mergeSearch" class="wide" type="search" data-t-placeholder="curation.mergeSearch" data-t-aria-label="curation.mergeSearch">
          <ul class="plain" id="mergeResults"></ul>
        </div>
        <div class="block">
          <h3 data-t="curation.rejectHeading"></h3>
          <div class="actions"><input id="rejectReason" class="grow" maxlength="1000" data-t-placeholder="curation.rejectReason" data-t-aria-label="curation.rejectReasonLabel"><button type="button" class="btn outline" id="reject" data-t="curation.reject"></button></div>
        </div>
      </div>
    </aside>
  </div>
  <div class="split" id="featuredView" hidden>
    <div class="panel">
      <p class="intro" data-t="curation.featuredIntro"></p>
      <ol class="sources" id="featured"></ol>
      <div class="list-foot"><button type="button" class="btn primary" id="saveFeatured" disabled data-t="curation.saveList"></button><span class="hint" id="featuredDirty" hidden data-t="curation.unsaved"></span></div>
      <p class="message" id="featuredMessage" role="status"></p>
    </div>
    <aside class="panel detail" id="featuredPanel" aria-labelledby="addSourceTitle">
      <div><h2 id="addSourceTitle" data-t="curation.addSource"></h2><p class="hint" data-t="curation.addSourceHint"></p></div>
      <label class="field"><span data-t="curation.sourceId"></span><input id="fSourceId" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span data-t="curation.sourceName"></span><input id="fName" autocomplete="off"></label>
      <label class="field"><span data-t="curation.sourceCategory"></span><input id="fCategory" autocomplete="off"></label>
      <div class="actions"><button type="button" class="btn" id="addFeatured" disabled data-t="curation.addToList"></button></div>
    </aside>
  </div>
</section>`

const queueScript = `
let submissions = [], reviewing = null
const matchReason = (match) => match.sameLyrics ? t('curation.sameLyrics') : t('curation.sameTitle')
const duplicateText = (s) => s.matches[0] ? t('curation.duplicateOf', { title: s.matches[0].title, reason: matchReason(s.matches[0]) }) : '—'

async function loadSubmissions() {
  showLoading($('submissions'), 4)
  try {
    ;({ submissions } = await api('/library/submissions'))
    renderSubmissions()
  } catch (error) { showError($('submissions'), 4, 'curation.loadFailed', error, loadSubmissions) }
}

function renderSubmissions() {
  if (!submissions.length) return showState($('submissions'), 4, t('curation.none'))
  showRows($('submissions'), submissions.map((s) => openableRow(s.title, '', [cell(s.churchName || '—', 'opt'), cell(when(s.submittedAt), 'nowrap opt'), cell(duplicateText(s))], () => openSubmission(s.id, true), reviewing === s.id)))
}

function mergeItem(song, note, primary = false) {
  const name = el('span', { className: 'grow', textContent: song.title })
  if (note) name.append(el('span', { className: 'sub', textContent: note }))
  return el('li', {}, name, button(t('curation.mergeInto'), () => decide({ decision: 'merged', librarySongId: song.id }, t('curation.merged', { title: song.title })), primary ? 'btn primary' : 'btn outline'))
}

function openSubmission(id, reveal) {
  const s = submissions.find((candidate) => candidate.id === id)
  reviewing = s ? s.id : null
  $('reviewEmpty').hidden = Boolean(s); $('reviewBody').hidden = !s
  $('reviewPanel').classList.toggle('is-empty', !s)
  renderSubmissions()
  if (!s) return
  $('rTitle').textContent = s.title
  const sent = s.churchName ? t('curation.sentBy', { when: when(s.submittedAt), church: s.churchName }) : t('curation.sent', { when: when(s.submittedAt) })
  $('rMeta').textContent = sent + (s.batchSize > 1 ? ' · ' + tn('curation.batch', s.batchSize) : '')
  $('rNote').textContent = s.note || ''; $('rNote').hidden = !s.note
  $('rSlides').replaceChildren(...s.slides.flatMap((slide) => {
    const text = el('p', { textContent: slide.text })
    return slide.label ? [el('p', { className: 'label', textContent: slide.label }), text] : [text]
  }))
  // The same lyrics are most likely the same song: merging, not approving, is the main action.
  const duplicate = s.matches.some((m) => m.sameLyrics)
  $('approve').className = duplicate ? 'btn' : 'btn primary'
  $('rMatches').replaceChildren(...s.matches.map((m) => mergeItem(m, matchReason(m), m.sameLyrics)))
  $('rMatchesBlock').hidden = s.matches.length === 0
  $('mergeSearch').value = ''; $('mergeResults').replaceChildren(); $('rejectReason').value = ''; $('reviewMessage').textContent = ''
  if (reveal) revealDetail($('reviewPanel'))
}

async function decide(body, done) {
  const buttons = $('reviewBody').querySelectorAll('button')
  buttons.forEach((b) => { b.disabled = true })
  $('reviewMessage').textContent = body.decision === 'rejected' ? t('curation.rejecting') : t('curation.publishing')
  try {
    await api('/library/submissions/' + reviewing + '/decision', { method: 'POST', body: JSON.stringify(body) })
    const next = submissions[submissions.findIndex((s) => s.id === reviewing) + 1]
    ;({ submissions } = await api('/library/submissions'))
    openSubmission(next?.id ?? submissions[0]?.id, false)
    $('reviewMessage').textContent = reviewing ? t('curation.nowReviewing', { done, title: $('rTitle').textContent }) : t('curation.queueEmpty', { done })
    if (reviewing) $('rTitle').focus(); else $('reviewEmpty').textContent = t('curation.noMoreWaiting', { done })
  } catch (error) { $('reviewMessage').textContent = error.message }
  finally { buttons.forEach((b) => { b.disabled = false }) }
}

$('mergeSearch').addEventListener('input', debounced(async () => {
  const query = $('mergeSearch').value.trim()
  if (query.length < 2) return $('mergeResults').replaceChildren()
  try {
    const { songs } = await api('/library/songs?q=' + encodeURIComponent(query))
    $('mergeResults').replaceChildren(...(songs.length ? songs.map((song) => mergeItem(song, '')) : [el('li', { className: 'hint', textContent: t('curation.noTitleMatch') })]))
  } catch (error) { if (!(error instanceof SignedOut)) $('mergeResults').replaceChildren(el('li', { className: 'hint', textContent: error.message })) }
}, 250))
$('approve').onclick = () => {
  if (!confirm(t('curation.approveConfirm', { title: $('rTitle').textContent }))) return
  decide({ decision: 'approved' }, t('curation.approved'))
}
$('reject').onclick = () => {
  if (!confirm(t('curation.rejectConfirm', { title: $('rTitle').textContent }))) return
  decide({ decision: 'rejected', reason: $('rejectReason').value.trim() || null }, t('curation.rejected'))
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
  if (!featured.length) return $('featured').replaceChildren(el('li', { className: 'hint', textContent: t('curation.noFeatured') }))
  $('featured').replaceChildren(...featured.map((source, index) => {
    const move = (by) => { const [item] = featured.splice(index, 1); featured.splice(index + by, 0, item); renderFeatured(true) }
    const text = el('span', { className: 'grow' }, el('span', { className: 'row-title', textContent: source.name }),
      el('span', { className: 'sub', textContent: source.sourceId + ' · ' + source.categoryName }))
    return el('li', {}, text,
      iconButton('up', t('curation.moveUp', { name: source.name }), index === 0, () => move(-1)),
      iconButton('down', t('curation.moveDown', { name: source.name }), index === featured.length - 1, () => move(1)),
      iconButton('close', t('curation.remove', { name: source.name }), false, () => { featured.splice(index, 1); renderFeatured(true) }))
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
    $('featured').replaceChildren(el('li', { className: 'hint' }, t('curation.featuredLoadFailed', { error: error.message }), button(t('common.tryAgain'), loadFeatured)))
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
  $('featuredMessage').textContent = t('common.saving')
  try {
    ;({ sources: featured } = await api('/library/featured', { method: 'PUT', body: JSON.stringify({ sources: featured }) }))
    renderFeatured(false); $('featuredMessage').textContent = t('curation.saved')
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
