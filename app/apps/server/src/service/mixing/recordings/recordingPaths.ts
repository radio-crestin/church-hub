import { isAbsolute, join, resolve } from 'node:path'

import type { Recording, RecordingTrack } from './types'
import { getDataDir } from '../../../utils/paths'
import { MixingInputError } from '../console/mixingErrors'

/** Where recordings live: `<data>/mixing/recordings`. */
export function recordingsDir(): string {
  return join(getDataDir(), 'mixing', 'recordings')
}

/** One recording's folder; refuses an id that could leave the recordings folder. */
export function recordingDir(id: string): string {
  if (!/^[A-Za-z0-9_.-]+$/.test(id) || id.startsWith('.')) {
    throw new MixingInputError(`Bad recording id: ${id}`)
  }
  return join(recordingsDir(), id)
}

/** A track's WAV: in the recording's folder, or where an import left it. */
export function trackPath(recording: Recording, track: RecordingTrack): string {
  return isAbsolute(track.file)
    ? track.file
    : resolve(recordingDir(recording.id), track.file)
}
