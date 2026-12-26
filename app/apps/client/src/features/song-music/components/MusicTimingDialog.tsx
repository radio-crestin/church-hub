import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { VerseSyncDialog } from '~/features/schedules/components/VerseSyncDialog'
import { useToast } from '~/ui/toast'
import { RepeatsStepper } from './RepeatsStepper'
import { useFileTiming } from '../hooks/useFileTiming'
import { playFileTiming, stopFileTiming } from '../service/songMusic'

interface MusicTimingDialogProps {
  fileId: number
  /** Only a MIDI file's tune can play more than once. */
  canRepeat: boolean
  songTitle: string
  onClose: () => void
}

/**
 * When each verse of a music file's song shows: the times Church Hub found,
 * corrected by ear, and how many times a short tune plays.
 */
export function MusicTimingDialog({
  fileId,
  canRepeat,
  songTitle,
  onClose,
}: MusicTimingDialogProps) {
  const { t } = useTranslation('music')
  const { showToast } = useToast()
  const [repeats, setRepeats] = useState<number>()
  const { timing: query, save } = useFileTiming(fileId, repeats)
  const { data, isError, isPlaceholderData } = query
  const timing = data?.timing

  const problem = isError
    ? 'songs.timing.failed'
    : data && !timing
      ? 'songs.timing.unavailable'
      : null
  useEffect(() => {
    if (!problem) return
    showToast(t(problem), 'error')
    onClose()
  }, [problem, showToast, t, onClose])

  const verses = useMemo(
    () =>
      data?.slides.map(({ label, text }) => ({ label: label ?? '', text })) ??
      [],
    [data],
  )

  if (!timing) return null

  const reset = async () => {
    await save.mutateAsync({ verseTimes: null, repeats: null })
    showToast(t('schedules:midi.syncSaved'), 'success')
    void stopFileTiming(fileId)
    onClose()
  }

  // Times left as found stay found: they follow the song when it is edited.
  const saveTimes = (times: number[]) => {
    const corrected =
      timing.source === 'ear' ||
      times.some((time, index) => time !== timing.times[index])
    return save.mutateAsync({
      verseTimes: corrected ? times : null,
      repeats: corrected || repeats !== undefined ? timing.parts.length : null,
    })
  }

  return (
    <VerseSyncDialog
      songTitle={songTitle}
      verses={verses}
      initialTimes={timing.times}
      durationSeconds={timing.seconds}
      play={(from) => playFileTiming(fileId, timing.parts.length, from)}
      stop={() => stopFileTiming(fileId)}
      onSave={saveTimes}
      onClose={onClose}
    >
      {canRepeat && (
        <RepeatsStepper
          repeats={timing.parts.length}
          isBusy={isPlaceholderData}
          onChange={(next) => {
            void stopFileTiming(fileId)
            setRepeats(next)
          }}
        />
      )}
      <div
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-fg-label"
        data-testid="music-timing-source"
        data-source={timing.source}
      >
        <span>{t(`songs.timing.${timing.source}`)}</span>
        {timing.source === 'ear' && (
          <button
            type="button"
            onClick={() => void reset()}
            disabled={save.isPending}
            data-testid="music-timing-reset"
            className="rounded-lg px-2 py-1 text-sm font-medium text-fg-body hover:bg-hover hover:text-fg disabled:opacity-50"
          >
            {t(canRepeat ? 'songs.timing.reset' : 'songs.timing.resetEven')}
          </button>
        )}
      </div>
    </VerseSyncDialog>
  )
}
