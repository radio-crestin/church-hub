interface Slide {
  id: number
  content: string
}

/**
 * Where the slide at `index` is once its song's slides changed: the one with
 * the same words (a sync, or an edit as text, gives them other ids), else the
 * same slide with its words corrected, else the same place. A chorus shown
 * its second time stays at its second time, so what comes next stays next.
 */
export function slideAfterChange(
  before: Slide[],
  index: number,
  after: Slide[],
): number {
  const shown = before[index]
  if (shown) {
    for (const key of ['content', 'id'] as const) {
      const isShown = (slide: Slide) => slide[key] === shown[key]
      const places = after.flatMap((slide, at) => (isShown(slide) ? [at] : []))
      const time = before.slice(0, index).filter(isShown).length
      const place = places[Math.min(time, places.length - 1)]
      if (place !== undefined) return place
    }
  }
  return Math.max(0, Math.min(index, after.length - 1))
}
