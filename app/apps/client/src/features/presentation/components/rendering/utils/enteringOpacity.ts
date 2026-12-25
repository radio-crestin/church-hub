/**
 * How opaque a line or word still coming in is right now; 1 once it has
 * arrived. Read it while the word is on the page: one taken off it has none.
 */
export function enteringOpacity(animation: Animation): number {
  if (animation.playState !== 'running') return 1
  const { target } = animation.effect as KeyframeEffect
  return target ? Number(getComputedStyle(target).opacity) : 1
}
