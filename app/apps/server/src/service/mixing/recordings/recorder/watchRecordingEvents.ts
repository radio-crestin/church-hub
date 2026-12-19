import {
  activeRecordings,
  countFrames,
  recordingPositionAt,
} from './activeRecordings'
import { countDroppedFrames } from './countDroppedFrames'
import { filesClosed } from './filesClosed'
import { finishRecording } from './finishRecording'
import { filesReleased } from './openFiles'
import { systemWriter } from './systemWriter'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { emitRecordingLive } from '../live/recordingLive'

/**
 * Follows the audio process for the recordings it runs: input levels to the pages on screen, a recording it
 * ended on its own (a write failed, the sound card went away, the process stopped) finished as interrupted, and its
 * files closed after a stop (filesClosed).
 */
export function watchRecordingEvents(): void {
  onAudioEvent((event) => {
    if (event.event === 'record.levels') {
      const active = activeRecordings.get(String(event.id))
      if (!active) return
      active.levels = event.peaks as number[]
      countFrames(active, Number(event.frames), Date.now())
      countDroppedFrames(active, Number(event.droppedFrames ?? 0))
      emitRecordingLive({
        kind: 'recording',
        id: active.id,
        levels: active.levels,
        positionMs:
          recordingPositionAt(active.id, Date.now()) ??
          (active.frames / active.sampleRate) * 1000,
        paused: active.pausedAt !== null,
        droppedFrames: active.droppedFrames,
      })
      return
    }
    if (event.event === 'record.ended') {
      const id = String(event.id)
      if (!activeRecordings.has(id)) return
      const why =
        event.reason === 'deviceLost'
          ? text('recordingError.deviceLost')
          : event.error
            ? text('recordingError.failed', {
                detail: rawText(String(event.error)),
              })
            : text('recordingError.stopped')
      void finishRecording(
        id,
        {
          frames: Number(event.frames),
          droppedFrames: Number(event.droppedFrames ?? 0),
          error: why,
        },
        systemWriter('A recording ended'),
      )
      return
    }
    if (event.event === 'record.finished') {
      filesReleased(String(event.id))
      filesClosed(
        String(event.id),
        Number(event.frames),
        event.error ? String(event.error) : null,
      )
      return
    }
    if (event.event === 'process.exited') {
      filesReleased()
      for (const active of [...activeRecordings.values()]) {
        mixingLogger.warn('The audio process stopped while recording', {
          id: active.id,
        })
        void finishRecording(
          active.id,
          {
            frames: active.frames,
            droppedFrames: active.droppedFrames,
            error: text('recordingError.processStopped'),
          },
          systemWriter('A recording ended'),
        )
      }
    }
  })
}
