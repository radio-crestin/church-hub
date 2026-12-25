import { haveSameShape } from './alignSlides'

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** Whether two slides (their syllables, line by line) can share a tune. */
function canShareTune(a: readonly number[], b: readonly number[]): boolean {
  if (haveSameShape(a, b)) return true
  // Broken into lines another way, but as long.
  return Math.abs(sum(a) - sum(b)) <= 0.25 * sum(a)
}

/**
 * Which of the slides the file plays (`played`) each slide of the song is sung
 * to: the next one, else the first with its tune; a refrain always to a
 * refrain, if the file has one. Null when a slide fits none, or when the tune
 * would start over in the middle: of itself (it starts again with its beginning
 * or, after an opening refrain, with its first verse) or of a verse.
 */
export function matchSections(
  played: readonly number[],
  slides: readonly number[][],
  refrains: readonly boolean[],
): number[] | null {
  const firstVerse = played.findIndex((slide) => !refrains[slide])
  const hasBoth = firstVerse !== -1 && played.some((slide) => refrains[slide])
  const sections: number[] = []
  for (const [i, lines] of slides.entries()) {
    const hasKind = played.some((slide) => refrains[slide] === refrains[i])
    const fits = (slide: number | undefined) =>
      slide !== undefined &&
      (!hasKind || refrains[slide] === refrains[i]) &&
      canShareTune(slides[slide] as number[], lines)
    const next = (sections.at(-1) ?? -1) + 1
    const section = fits(played[next]) ? next : played.findIndex(fits)
    if (section === -1) return null
    if (i > 0 && next === played.length) {
      if (section !== 0 && section !== firstVerse) return null
      if (hasBoth && refrains[i] === refrains[i - 1]) return null
    }
    sections.push(section)
  }
  return sections
}
