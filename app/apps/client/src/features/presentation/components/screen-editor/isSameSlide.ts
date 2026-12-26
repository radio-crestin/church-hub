import type { ContentType, ScreenWithConfigs } from '../../types'

interface DrawnSlide {
  screen: ScreenWithConfigs
  contentType: ContentType
}

/**
 * The layouts a slide type is drawn with: its own, the song's for every song
 * slide (its chord look, see ScreenContent) and the empty slide's, whose
 * background a layout without one takes (see resolveScreenBackground).
 */
function layoutsOf(contentType: ContentType): ContentType[] {
  return contentType.startsWith('song')
    ? [contentType, 'song', 'empty']
    : [contentType, 'empty']
}

/** Whether two versions of a theme draw the same slide of a type. */
export function isSameSlide(before: DrawnSlide, after: DrawnSlide): boolean {
  if (before.contentType !== after.contentType) return false
  if (before.screen === after.screen) return true

  const { contentConfigs: layoutsBefore, ...screenBefore } = before.screen
  const { contentConfigs: layoutsAfter, ...screenAfter } = after.screen
  const keys = new Set([
    ...Object.keys(screenBefore),
    ...Object.keys(screenAfter),
  ]) as Set<keyof typeof screenBefore>
  return (
    [...keys].every((key) => Object.is(screenBefore[key], screenAfter[key])) &&
    layoutsOf(after.contentType).every(
      (type) => layoutsBefore[type] === layoutsAfter[type],
    )
  )
}
