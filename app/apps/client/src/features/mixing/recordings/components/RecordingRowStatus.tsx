import { useTranslation } from 'react-i18next'

import { DroppedAudioText } from './DroppedAudioText'
import { planText } from '../../utils/planText'
import type { Recording } from '../types'

/**
 * A row's status: recording, importing with its progress, interrupted with
 * why; what it lost, if anything, after it; nothing for a clean take.
 */
export function RecordingRowStatus({ recording }: { recording: Recording }) {
  const { t } = useTranslation('mixing')
  if (recording.status === 'recording') {
    return (
      <span className="text-xs font-medium text-fg">
        {t('recordings.status.recording')}
      </span>
    )
  }
  if (recording.status === 'importing') {
    const percent = Math.round((recording.imported?.progress ?? 0) * 100)
    return (
      <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-fg-label tabular-nums">
        {t('recordings.status.importing', { percent })}
        <span
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('recordings.status.importProgress')}
          className="h-1 w-16 overflow-hidden rounded-full bg-field"
        >
          <span
            className="block h-full bg-fg-label"
            style={{ width: `${percent}%` }}
          />
        </span>
      </span>
    )
  }
  const dropped = (
    <DroppedAudioText
      droppedFrames={recording.droppedFrames}
      sampleRate={recording.sampleRate}
      variant="row"
    />
  )
  if (recording.status === 'interrupted') {
    const why = recording.error
      ? t('recordings.status.interruptedWhy', {
          why: planText(recording.error, t),
        })
      : t('recordings.status.interrupted')
    return (
      <>
        {/* The name keeps its place: the reason takes what is left of the line. */}
        <span
          data-tooltip={why}
          className="min-w-20 flex-1 basis-0 truncate text-xs text-fg-hint"
        >
          {why}
        </span>
        {dropped}
      </>
    )
  }
  return (
    <>
      {(recording.imported?.silent ||
        (recording.imported?.missing?.length ?? 0) > 0) && (
        <span className="shrink-0 text-xs text-warning">
          {t(
            recording.imported?.silent
              ? 'recordings.status.noSound'
              : 'recordings.status.incomplete',
          )}
        </span>
      )}
      {dropped}
    </>
  )
}
