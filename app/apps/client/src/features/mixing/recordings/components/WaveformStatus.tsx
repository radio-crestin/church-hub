import { useTranslation } from 'react-i18next'

import type { RecordingWaveform } from '../types'

interface WaveformStatusProps {
  waveform: RecordingWaveform | undefined
  tracks: number
}

/** Over the lanes: how far the waveform is read, so blank lanes never pass for an empty recording, or that it failed. */
export function WaveformStatus({ waveform, tracks }: WaveformStatusProps) {
  const { t } = useTranslation('mixing')
  if (!waveform?.reading && !waveform?.error) return null
  return (
    <p
      role={waveform.error ? 'alert' : 'status'}
      data-testid="mixing-recordings-waveform-status"
      // The timeline under it is this much shorter on a phone: its scroll bar stays over the tabs.
      data-waveform-status
      className={`border-b border-line px-4 py-2 text-sm tabular-nums ${waveform.error ? 'text-warning' : 'text-fg-hint'}`}
    >
      {waveform.error
        ? t('recordings.waveform.failed', { why: waveform.error })
        : t('recordings.waveform.reading', {
            done: Object.keys(waveform.tracks).length,
            count: tracks,
          })}
    </p>
  )
}
