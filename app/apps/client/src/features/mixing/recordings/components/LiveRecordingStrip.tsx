import { Pause, Play, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { DroppedAudioText } from './DroppedAudioText'
import { InputMeter } from './InputMeter'
import { LiveClock } from './LiveClock'
import { MissingInputsText } from './MissingInputsText'
import { NoteAddField } from './NoteAddField'
import { ToolError } from './ToolError'
import { useInfo } from '../../hooks/useInfoLine'
import { useDroppedFrames } from '../hooks/useDroppedFrames'
import { useRecordingAction } from '../hooks/useRecordingAction'
import { readRecordingLive } from '../service/recordingLiveStore'
import type { Recording } from '../types'
import { recordingName } from '../utils/recordingName'

interface LiveRecordingStripProps {
  recording: Recording
  canControl: boolean
}

/**
 * The recording running now: its name and time, Pause/Resume and Stop, a
 * console-style meter per track side by side, and a note at this moment.
 */
export function LiveRecordingStrip({
  recording,
  canControl,
}: LiveRecordingStripProps) {
  const { t } = useTranslation('mixing')
  const pause = useRecordingAction<object>('recording_pause')
  const resume = useRecordingAction<object>('recording_resume')
  const stop = useRecordingAction<object>('recording_stop')
  const paused = recording.pausedAt !== null
  const droppedFrames = useDroppedFrames(recording)
  const elapsed = (now: number) => {
    const live = readRecordingLive()
    if (live?.id !== recording.id) return recording.durationMs
    return live.paused ? live.positionMs : live.positionMs + (now - live.at)
  }
  const stopInfo = useInfo(t('recordings.live.stopHint'))
  const busy = pause.isPending || resume.isPending || stop.isPending
  return (
    <section
      aria-label={t('recordings.live.title')}
      data-testid="mixing-recordings-live"
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <h3 className="min-w-0 truncate text-base font-medium text-fg">
            {recordingName(recording, t)}
          </h3>
          <LiveClock
            timeAt={elapsed}
            testId="mixing-recordings-live-time"
            className="text-base text-fg"
          />
          <span className="text-sm text-fg-hint">
            {paused
              ? t('recordings.live.paused')
              : t('recordings.live.recording')}
          </span>
        </div>
        {canControl && (
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              data-testid="mixing-recordings-live-pause"
              onClick={() =>
                (paused ? resume : pause).mutate({ recordingId: recording.id })
              }
              className="max-md:h-11"
            >
              {paused ? (
                <Play strokeWidth={1.75} className="h-3.5 w-3.5" />
              ) : (
                <Pause strokeWidth={1.75} className="h-3.5 w-3.5" />
              )}
              {paused
                ? t('recordings.live.resume')
                : t('recordings.live.pause')}
            </Button>
            {/* Apart from Pause, so a slip in a dark room doesn't end the take. */}
            <span aria-hidden="true" className="h-6 w-px bg-line" />
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              data-tooltip={t('recordings.live.stopHint')}
              {...stopInfo}
              data-testid="mixing-recordings-live-stop"
              onClick={() => stop.mutate({ recordingId: recording.id })}
              className="max-md:h-11"
            >
              <Square strokeWidth={1.75} className="h-3.5 w-3.5" />
              {t('recordings.live.stop')}
            </Button>
          </div>
        )}
      </div>
      {recording.missing && <MissingInputsText missing={recording.missing} />}
      <DroppedAudioText
        droppedFrames={droppedFrames}
        sampleRate={recording.sampleRate}
        variant="live"
      />
      <div
        data-testid="mixing-recordings-meters"
        className="flex gap-0.5 overflow-x-auto pb-1 scrollbar-thin"
      >
        {recording.tracks.map((track) => (
          <InputMeter
            key={track.index}
            recordingId={recording.id}
            track={track}
          />
        ))}
      </div>
      <ToolError error={pause.error ?? resume.error ?? stop.error} />
      {canControl && (
        <NoteAddField
          recordingId={recording.id}
          testId="mixing-recordings-live-note"
        />
      )}
    </section>
  )
}
