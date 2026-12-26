import { useState } from 'react'

import { usePresentationState } from '~/features/presentation/hooks'
import { useAfterUpdateQuery } from './useAfterUpdateQuery'

/** How often a notice still to show asks whether something went on air. */
const ON_AIR_POLL_MS = 3000

/**
 * Whether nothing has been on air since this window opened: no presentation,
 * live stream or recording, over which nothing may appear. A pause between
 * two songs is still the service. False until it is known, and kept up to
 * date while `watch`.
 */
export function useQuietStart(watch: boolean): boolean {
  const { data } = useAfterUpdateQuery(watch ? ON_AIR_POLL_MS : false)
  // Pushed by the socket: gone the moment something is presented.
  const { data: presentation } = usePresentationState()
  const [wasOnAir, setWasOnAir] = useState(false)
  if (!data || !presentation) return false

  const isPresenting =
    !presentation.isHidden &&
    (presentation.temporaryContent !== null ||
      presentation.currentSongSlideId !== null)
  const isOnAir = data.onAir || isPresenting
  if (isOnAir && !wasOnAir) setWasOnAir(true)
  return !isOnAir && !wasOnAir
}
