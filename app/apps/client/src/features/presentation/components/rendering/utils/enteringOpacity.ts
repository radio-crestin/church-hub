/**
 * How opaque a line or word still coming in is right now; 1 once it has
 * arrived (or never animated).
 */
export function enteringOpacity(animation: Animation | undefined): number {
  if (!animation || animation.playState !== 'running') return 1
  const { target } = animation.effect as KeyframeEffect
  return target ? Number(getComputedStyle(target).opacity) : 1
}
