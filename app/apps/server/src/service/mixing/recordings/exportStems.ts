import { copyFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { freePath } from './freePath'
import { getRecording } from './getRecording'
import { trackFileName } from './recordingNames'
import { trackPath } from './recordingPaths'
import { MixingConflictError, MixingInputError } from '../console/mixingErrors'

const safe = (name: string) => name.replace(/[\\/:*?"<>|]/g, '-').trim()

/**
 * Copies each track as "<recording> - 03 Snare.wav" into `folder` (an absolute path; default Downloads/<recording>);
 * a file already there is kept, the copy gets " (2)". Answers the files written.
 */
export function exportStems(
  id: string,
  folder?: string,
): { folder: string; files: string[] } {
  const recording = getRecording(id)
  if (recording.status === 'recording' || recording.status === 'importing') {
    throw new MixingConflictError(
      `Wait for the ${recording.status === 'recording' ? 'recording to stop' : 'import to finish'} before exporting it.`,
    )
  }
  if (folder !== undefined && !isAbsolute(folder)) {
    throw new MixingInputError(
      `Give the folder as a full path on this computer, not "${folder}".`,
    )
  }
  const target = folder ?? join(homedir(), 'Downloads', safe(recording.name))
  mkdirSync(target, { recursive: true })
  const written = new Set<string>()
  const files = recording.tracks.map((track) => {
    // Named by the track's number and name: two tracks an import used from same-named files don't collide.
    const name = trackFileName(track.index, track.name).replace(/^tracks\//, '')
    const file = freePath(
      join(target, `${safe(recording.name)} - ${name}`),
      written,
    )
    copyFileSync(trackPath(recording, track), file)
    written.add(file)
    return file
  })
  return { folder: target, files }
}
