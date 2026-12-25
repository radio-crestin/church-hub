import { useState } from 'react'

import { usePresentationState } from '~/features/presentation/hooks'
import { useAfterUpdateQuery } from './useAfterUpdateQuery'

/** How often a notice still to show asks whether something went on air. */
const ON_AIR_POLL_MS = 3000

/**
 * Whether a presentation, a live stream or a recording runs, over which
 * nothing may appear, and whether one ran since this window opened
 * (`wasOnAir`): a pause between two songs is still the service. On air until
 * it is known. Kept up to date while `watch`.
 */
export function useOnAir(watch: boolean) {
  const { data } = useAfterUpdateQuery(watch ? ON_AIR_POLL_MS : false)
  // Pushed by the socket: gone the moment something is presented.
  const { data: presentation } = usePresentationState()
  const [wasOnAir, setWasOnAir] = useState(false)
  if (!data || !presentation) return { isOnAir: true, wasOnAir }

  const isPresenting =
    !presentation.isHidden &&
    (presentation.temporaryContent !== null ||
      presentation.currentSongSlideId !== null)
  const isOnAir = data.onAir || isPresenting
  if (isOnAir && !wasOnAir) setWasOnAir(true)
  return { isOnAir, wasOnAir: wasOnAir || isOnAir }
}
