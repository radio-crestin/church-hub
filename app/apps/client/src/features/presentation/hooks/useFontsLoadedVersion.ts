import { useEffect, useState } from 'react'

import { getFontFamilyStack } from '../utils/getFontFamilyStack'

/** A font family's name as a stack or a FontFace gives it, compared as such. */
const familyName = (family: string) =>
  family
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .toLowerCase()

/** How many of the page's web fonts are in, of the families in `stack`. */
function countLoadedFonts(stack?: string): number {
  if (typeof document === 'undefined' || !document.fonts) return 0
  const families = stack ? new Set(stack.split(',').map(familyName)) : null
  return [...document.fonts].filter(
    ({ status, family }) =>
      status === 'loaded' && (!families || families.has(familyName(family))),
  ).length
}

/**
 * A number that changes each time the page finishes loading a web font the
 * text draws with. Bundled fonts load lazily, the first time text uses them, so
 * text measured before that was measured in a fallback font; depending on this
 * number re-measures it once the real font is in.
 *
 * A font of another family (the "Amin!" under a song's last slide loads its own
 * the first time it shows) changes nothing in this text, nor the number:
 * re-measuring the slide then would lay its text out again in the middle of the
 * slide change. Without `fontFamily`, every font counts.
 */
export function useFontsLoadedVersion(fontFamily?: string | null): number {
  const stack = getFontFamilyStack(fontFamily)
  const [version, setVersion] = useState(() => countLoadedFonts(stack))

  useEffect(() => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts
    if (!fonts) return
    const countWhenReady = () =>
      void fonts.ready.then(() => setVersion(countLoadedFonts(stack)))
    // Fonts on their way already, or in since the first render.
    countWhenReady()
    // Asked again at each round of loading: WebKit (the app on a Mac) can be
    // "ready" between two, this font still on its way, and has no `loadingdone`.
    fonts.addEventListener('loading', countWhenReady)
    return () => fonts.removeEventListener('loading', countWhenReady)
  }, [stack])

  return version
}
