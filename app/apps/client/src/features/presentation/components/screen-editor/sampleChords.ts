import { slideChordLines } from '@church-hub/song-formats'

import type { ChordMapping } from '~/features/songs/types'

const CHORDS = ['G', 'D', 'Em', 'C', 'G', 'D7', 'Am', 'C']

/**
 * Chords for the editor's sample lyrics, two per line (on its first and its
 * middle word), so the chord size can be tuned on the preview.
 */
export function sampleChords(text: string): ChordMapping[] {
  return slideChordLines(text, []).flatMap((line, lineIndex) => {
    const picks = [...new Set([0, Math.floor(line.length / 2)])]
    return picks
      .filter((index) => index < line.length)
      .map((index, n) => ({
        wordIndex: line[index].wordIndex,
        chord: CHORDS[(lineIndex * 2 + n) % CHORDS.length],
      }))
  })
}
