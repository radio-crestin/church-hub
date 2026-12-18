import { z } from 'zod'

import { recordingIdArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { trackTap } from '../../recordings/analysis/trackTap'
import { getRecording } from '../../recordings/getRecording'
import { listRecordings } from '../../recordings/listRecordings'
import { recordedMs } from '../../recordings/recordedMs'
import { recordingDir, trackPath } from '../../recordings/recordingPaths'

export const recordingFilesTool = defineTool({
  name: 'recording_files',
  description:
    "Where a recording's audio is on this computer, for reading it in Python (church_hub.data.recording): its folder, status, sample rate, length, notes, the console kind it was recorded on (mixerType: x32 or xair; null for an import), and each track's WAV (24-bit mono) with its USB channel, console channel, name, input and, on an X Air, the tap its USB send took it at (AIN and IN: before the channel's filter and EQ). Without recordingId: the newest recording.",
  input: z.object({ recordingId: recordingIdArg.optional() }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ recordingId }) => {
    const recording = recordingId
      ? getRecording(recordingId)
      : listRecordings()[0]
    if (!recording) return { recording: null }
    return {
      id: recording.id,
      name: recording.name,
      status: recording.status,
      dir: recordingDir(recording.id),
      sampleRate: recording.sampleRate,
      durationMs: Math.round(recordedMs(recording)),
      mixerType: recording.routing.before?.kind ?? null,
      tracks: recording.tracks.map((t) => ({
        index: t.index,
        channel: t.channel,
        name: t.name,
        input: t.input,
        file: trackPath(recording, t),
        ...(trackTap(recording, t.index) && {
          tap: trackTap(recording, t.index),
        }),
        ...(t.link && { link: t.link }),
      })),
      notes: recording.notes,
    }
  },
})
