import { existsSync, readFileSync } from 'node:fs'

import { analysisRecordingFile } from './analysisRecordingsDir'
import { listAnalysisRecordingIds } from './listAnalysisRecordingIds'
import { MixingInputError } from '../../console/mixingErrors'
import {
  type AnalysisRecording,
  latestAnalysisRecording,
} from '../analysisRecorder'

interface SavedFrame {
  t: number
  bins: string
  levels: string
}

const int16 = (text: string) => {
  const bytes = Buffer.from(text, 'base64')
  return new Int16Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  )
}

/**
 * An analyser recording by its id (osc_stop_rta_recording's `id`): the one
 * running or last made, or one kept on disk. AI Mixing: the spectrogram
 * tools' `recordingPath`.
 */
export function analysisRecordingById(id: string): AnalysisRecording {
  const latest = latestAnalysisRecording()
  if (latest?.id === id) return latest
  const file = analysisRecordingFile(id)
  if (!existsSync(file)) {
    const kept = listAnalysisRecordingIds()
    throw new MixingInputError(
      `No analyser recording ${id}. Kept: ${kept.length > 0 ? kept.join(', ') : 'none'}`,
    )
  }
  const saved = JSON.parse(readFileSync(file, 'utf8')) as Omit<
    AnalysisRecording,
    'frames'
  > & { frames: SavedFrame[] }
  return {
    ...saved,
    frames: saved.frames.map((frame) => ({
      t: frame.t,
      bins: int16(frame.bins),
      levels: int16(frame.levels),
    })),
  }
}
