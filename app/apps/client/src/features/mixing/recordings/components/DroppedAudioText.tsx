import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatLostAudio } from '../utils/formatLostAudio'

interface DroppedAudioTextProps {
  droppedFrames: number
  sampleRate: number
  /** `live` while it records (with what to do), `row` in the list. */
  variant: 'live' | 'row'
}

/** How much audio a recording lost because the computer fell behind: never silent. */
export function DroppedAudioText({
  droppedFrames,
  sampleRate,
  variant,
}: DroppedAudioTextProps) {
  const { t, i18n } = useTranslation('mixing')
  if (droppedFrames <= 0) return null
  const lost = formatLostAudio(droppedFrames, sampleRate, i18n.language)
  const live = variant === 'live'
  return (
    <span
      role={live ? 'status' : undefined}
      data-tooltip={
        live ? undefined : t('recordings.status.droppedHint', { lost })
      }
      data-testid="mixing-recordings-dropped"
      className={`flex gap-1.5 text-warning tabular-nums ${live ? 'min-w-0 items-start text-sm' : 'shrink-0 items-center text-xs'}`}
    >
      <TriangleAlert
        aria-hidden="true"
        strokeWidth={1.75}
        className={`h-3.5 w-3.5 shrink-0 ${live ? 'mt-[3px]' : ''}`}
      />
      <span>
        {t(live ? 'recordings.live.dropped' : 'recordings.status.dropped', {
          lost,
        })}
      </span>
    </span>
  )
}
