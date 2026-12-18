import { useState } from 'react'

import type { PeqBand, SpeakerResponse } from '../acoustics/types'

/**
 * The EQ bands shown for each speaker of a measurement: what is on the
 * console from it, else the suggestions, until someone moves one. Edits
 * stay per speaker while the tab is open; `reset` drops one speaker's.
 */
export function useEditedBands(measurementId: string | null) {
  const [edits, setEdits] = useState<{
    measurementId: string | null
    bands: Record<string, PeqBand[]>
  }>({ measurementId, bands: {} })
  const current = edits.measurementId === measurementId ? edits.bands : {}

  const bandsOf = (speaker: SpeakerResponse): PeqBand[] =>
    current[speaker.speakerId] ??
    speaker.appliedPeq ??
    speaker.suggestions.peq ??
    []

  const setBand = (speaker: SpeakerResponse, index: number, band: PeqBand) =>
    setEdits({
      measurementId,
      bands: {
        ...current,
        [speaker.speakerId]: bandsOf(speaker).map((b, i) =>
          i === index ? band : b,
        ),
      },
    })

  const reset = (speakerId: string) => {
    const { [speakerId]: _dropped, ...rest } = current
    setEdits({ measurementId, bands: rest })
  }

  return {
    bandsOf,
    setBand,
    reset,
    edited: (speakerId: string) => speakerId in current,
  }
}
