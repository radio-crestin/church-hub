import type { SlideTemplate } from '../../types'

const THEME_VIDEO = /\/theme-backgrounds\/([a-z0-9-]+)\.mp4$/

/**
 * The name of the theme video a template plays (a built-in one's, or a
 * church's own theme copied from it), which may be a moving background to
 * download; null when it plays none.
 */
export function movingBackgroundOf(
  template: Pick<SlideTemplate, 'layouts'>,
): string | null {
  for (const layout of Object.values(template.layouts)) {
    const name = layout.background?.videoUrl?.match(THEME_VIDEO)?.[1]
    if (name) return name
  }
  return null
}
