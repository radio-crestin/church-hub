import { useTranslation } from 'react-i18next'

import { useTrackClipped } from '../hooks/useTrackClipped'
import { clearTrackClip } from '../service/recordingLiveStore'

/**
 * The cap above a recorded track's meter: it fills in `clip` red once the
 * track reaches full scale, and holds until clicked.
 */
export function TrackClipLight({
  track,
  name,
}: {
  track: number
  name: string
}) {
  const { t } = useTranslation('mixing')
  const clipped = useTrackClipped(track)
  return (
    <button
      type="button"
      disabled={!clipped}
      aria-label={
        clipped ? t('meters.clearClip', { name }) : t('meters.noClip', { name })
      }
      data-clipped={clipped}
      onClick={() => clearTrackClip(track)}
      className={`relative h-1.5 w-full shrink-0 rounded-sm outline-none after:absolute after:-inset-x-1 after:-inset-y-2 focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:after:-inset-x-4 [@media(pointer:coarse)]:after:-inset-y-5 ${
        clipped ? 'cursor-pointer bg-clip' : 'cursor-default bg-field'
      }`}
    />
  )
}
