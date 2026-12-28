import { canSilenceFrames } from './silentWhileHidden'

/**
 * Whether a hidden page stays in the document, undrawn: an iframe moved in it
 * loads again. Where the browser can't keep a hidden site silent, nobody
 * could stop its sound: that one goes, and loads again on return. A frame the
 * app wrote itself (srcdoc) has no such sound and stays.
 */
export function staysInDocument(box: HTMLElement): boolean {
  const frames = [...box.querySelectorAll('iframe')]
  if (frames.length === 0) return false
  return canSilenceFrames() || frames.every((frame) => !frame.src)
}
