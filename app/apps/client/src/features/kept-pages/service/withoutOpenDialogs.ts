/**
 * Hides `box` with its modal dialogs shut. A dialog that leaves the document
 * keeps its `open` attribute but is no longer modal, and the effect that
 * opens it again on return would fail on it. The attribute goes, rather than
 * `close()`: the page didn't close it, and must not hear that it did.
 */
export function withoutOpenDialogs(box: HTMLElement, hide: () => void): void {
  const dialogs = [
    ...box.querySelectorAll<HTMLDialogElement>('dialog:modal'),
  ].map((dialog) => ({ dialog, place: document.createComment('dialog') }))
  // Out of the document is what takes a dialog out of the top layer, also
  // when the box itself stays (a page with a website in it).
  for (const { dialog, place } of dialogs) {
    dialog.replaceWith(place)
    dialog.removeAttribute('open')
  }
  hide()
  for (const { dialog, place } of dialogs) place.replaceWith(dialog)
}
