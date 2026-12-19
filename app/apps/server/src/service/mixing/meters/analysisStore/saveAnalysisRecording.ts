import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  analysisRecordingFile,
  analysisRecordingsDir,
} from './analysisRecordingsDir'
import type { AnalysisRecording } from '../analysisRecorder'

/** The newest recordings kept on disk; older ones are deleted. */
export const KEPT_ANALYSIS_RECORDINGS = 20

const base64 = (values: Int16Array) =>
  Buffer.from(values.buffer, values.byteOffset, values.byteLength).toString(
    'base64',
  )

/**
 * Keeps a stopped analyser recording on disk, so osc_generate_spectrogram
 * can read it again by id after newer ones or a restart, and deletes the
 * ones beyond the newest KEPT_ANALYSIS_RECORDINGS.
 */
export async function saveAnalysisRecording(
  recording: AnalysisRecording,
): Promise<void> {
  const dir = analysisRecordingsDir()
  await mkdir(dir, { recursive: true })
  const file = {
    ...recording,
    frames: recording.frames.map((frame) => ({
      t: frame.t,
      bins: base64(frame.bins),
      levels: base64(frame.levels),
    })),
  }
  await writeFile(analysisRecordingFile(recording.id), JSON.stringify(file))
  const kept = (await readdir(dir))
    .filter((name) => /^rec-\d+\.json$/.test(name))
    .sort((a, b) => Number(b.slice(4, -5)) - Number(a.slice(4, -5)))
  for (const name of kept.slice(KEPT_ANALYSIS_RECORDINGS)) {
    await rm(join(dir, name), { force: true })
  }
}
