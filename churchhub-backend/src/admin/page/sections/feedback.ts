import { icon } from '../icons'

/**
 * Feedback: what people sent with the app's Feedback button, newest first,
 * each with its marked-up picture (read only when opened, shown whole in a
 * dialog) and what it was sent from.
 */
const markup = `
<section class="section" id="section-feedback" hidden>
  <div class="split">
    <div class="panel">
      <p class="intro" data-t="feedback.intro"></p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th data-t="feedback.columns.message"></th><th class="opt" data-t="feedback.columns.page"></th><th data-t="feedback.columns.sent"></th></tr></thead>
        <tbody id="feedback"></tbody>
      </table></div>
      <div class="list-foot"><span class="hint" id="feedbackCount" role="status"></span><button type="button" class="btn" id="feedbackMore" hidden data-t="common.loadMore"></button></div>
    </div>
    <aside class="panel detail is-empty" id="feedbackPanel" data-t-aria-label="feedback.detailLabel">
      <p class="hint" id="feedbackEmpty" data-t="feedback.pick"></p>
      <div class="block" id="feedbackBody" hidden>
        <h2 id="fbSent" tabindex="-1"></h2>
        <p class="fb-message" id="fbMessage"></p>
        <button type="button" class="picture" id="fbPictureOpen" data-t-aria-label="feedback.openPicture" hidden><img id="fbPicture" data-t-alt="feedback.picture"></button>
        <p class="hint" id="fbPictureState" role="status"></p>
        <div class="block" id="fbNotesBlock"><h3 data-t="feedback.notes"></h3><ol class="fb-notes" id="fbNotes"></ol></div>
        <dl class="facts" id="fbFacts"></dl>
        <div class="actions"><button type="button" class="btn outline" id="fbDelete" data-t="feedback.delete"></button></div>
        <p class="message" id="fbMessageState" role="status"></p>
      </div>
    </aside>
  </div>
  <dialog class="picture-dialog" id="fbDialog" data-t-aria-label="feedback.picture"><button type="button" class="btn icon" id="fbDialogClose" data-t-aria-label="feedback.closePicture">${icon('close')}</button><img id="fbDialogPicture" data-t-alt="feedback.picture"></dialog>
</section>`

const script = `
let feedback = [], feedbackPage = 0, feedbackTotal = 0, feedbackOpen = null

/** The list's line for one message: its first words, else its notes, else that it is only a picture. */
const feedbackTitle = (f) => (f.message || f.pictureNotes.join(' · ') || t('feedback.onlyPicture')).slice(0, 140)

function renderFeedback(more) {
  $('feedbackCount').textContent = feedback.length ? tn('feedback.count', feedbackTotal) : ''
  $('feedbackMore').hidden = !more
  if (!feedback.length) return showState($('feedback'), 3, t('feedback.none'))
  showRows($('feedback'), feedback.map((f) => openableRow(feedbackTitle(f), f.hasPicture && f.message ? t('feedback.withPicture') : '', [cell(f.route || '—', 'mono opt'), cell(when(f.sentAt), 'nowrap')], () => openFeedback(f.id, true), f.id === feedbackOpen)))
}

async function loadFeedback(next = false) {
  const page = next ? feedbackPage + 1 : 1
  if (!next) showLoading($('feedback'), 3)
  $('feedbackMore').disabled = true
  try {
    const answer = await api('/feedback?page=' + page)
    // Something sent since moves the pages along: never list the same one twice.
    const known = new Set(next ? feedback.map((f) => f.id) : [])
    feedback = (next ? feedback : []).concat(answer.feedback.filter((f) => !known.has(f.id)))
    feedbackPage = page; feedbackTotal = answer.total
    renderFeedback(answer.hasMore)
  } catch (error) {
    if (error instanceof SignedOut) return
    if (next) $('feedbackCount').textContent = t('common.loadMoreFailed', { error: error.message })
    else showError($('feedback'), 3, 'feedback.loadFailed', error, () => loadFeedback())
  } finally { $('feedbackMore').disabled = false }
}

const feedbackFacts = (f) => [
  ['page', f.route], ['email', f.email], ['appVersion', f.appVersion], ['system', f.osVersion], ['window', f.viewport], ['supportId', f.supportId],
].filter(([, value]) => value).flatMap(([name, value]) => [el('dt', { textContent: t('feedback.facts.' + name) }), el('dd', {}, ...breakable(value))])

async function openFeedback(id, reveal) {
  const f = feedback.find((candidate) => candidate.id === id)
  feedbackOpen = f ? f.id : null
  $('feedbackEmpty').hidden = Boolean(f); $('feedbackBody').hidden = !f
  $('feedbackPanel').classList.toggle('is-empty', !f)
  renderFeedback(!$('feedbackMore').hidden)
  $('fbPictureOpen').hidden = true; $('fbPicture').removeAttribute('src'); $('fbMessageState').textContent = ''
  if (!f) return
  $('fbSent').textContent = t('feedback.sentAt', { when: when(f.sentAt) })
  $('fbMessage').textContent = f.message; $('fbMessage').hidden = !f.message
  $('fbNotes').replaceChildren(...f.pictureNotes.map((note) => el('li', { textContent: note })))
  $('fbNotesBlock').hidden = f.pictureNotes.length === 0
  $('fbFacts').replaceChildren(...feedbackFacts(f))
  $('fbPictureState').textContent = f.hasPicture ? t('feedback.loadingPicture') : t('feedback.noPicture')
  if (reveal) revealDetail($('feedbackPanel'))
  if (!f.hasPicture) return
  try {
    const { picture } = await api('/feedback/' + f.id + '/picture')
    if (feedbackOpen !== f.id) return
    $('fbPicture').src = picture; $('fbPictureOpen').hidden = false; $('fbPictureState').textContent = ''
  } catch (error) {
    if (!(error instanceof SignedOut) && feedbackOpen === f.id) $('fbPictureState').textContent = t('feedback.pictureFailed', { error: error.message })
  }
}

$('feedbackMore').onclick = () => loadFeedback(true)
$('fbPictureOpen').onclick = () => { $('fbDialogPicture').src = $('fbPicture').src; $('fbDialog').showModal() }
$('fbDialog').onclick = (event) => { if (event.target !== $('fbDialogPicture')) $('fbDialog').close() }
$('fbDelete').onclick = async () => {
  if (!confirm(t('feedback.deleteConfirm'))) return
  $('fbDelete').disabled = true
  try {
    await api('/feedback/' + feedbackOpen, { method: 'DELETE' })
    feedback = feedback.filter((f) => f.id !== feedbackOpen); feedbackTotal -= 1
    openFeedback(null)
  } catch (error) { if (!(error instanceof SignedOut)) $('fbMessageState').textContent = t('feedback.deleteFailed', { error: error.message }) }
  finally { $('fbDelete').disabled = false }
}
SECTIONS.feedback = { show: () => loadFeedback() }
`

export const feedbackSection = { markup, script }
