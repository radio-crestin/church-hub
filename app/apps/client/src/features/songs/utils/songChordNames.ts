import { chordsForSlide } from './chordsForSlide'
import type { LocalSlide } from '../types'

/** Every chord the song uses, once each, in the order they first appear. */
export function songChordNames(slides: LocalSlide[]): string[] {
  const names = new Set<string>()
  for (const slide of slides) {
    for (const { chord } of [...chordsForSlide(slide)].sort(
      (a, b) => a.wordIndex - b.wordIndex,
    )) {
      names.add(chord)
    }
  }
  return [...names]
}
