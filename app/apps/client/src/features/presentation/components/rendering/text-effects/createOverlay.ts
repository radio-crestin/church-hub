/**
 * A copy of the text's box, over it and in its font and colour, for the pieces
 * an effect draws apart (letters, masked words, the light). It lives only
 * while the effect plays, and shows only through the effect's own animation,
 * so the text itself, with its selection and highlights, is never touched.
 * Hidden from assistive tech and the mouse.
 */
export function createOverlay(text: HTMLElement): HTMLElement {
  const overlay = text.cloneNode(false) as HTMLElement
  overlay.removeAttribute('data-style-anchor')
  overlay.setAttribute('aria-hidden', 'true')
  overlay.setAttribute('data-text-effect', '')
  Object.assign(overlay.style, {
    position: 'absolute',
    inset: '0',
    display: 'block',
    opacity: '0',
    pointerEvents: 'none',
    userSelect: 'none',
  })
  return overlay
}
