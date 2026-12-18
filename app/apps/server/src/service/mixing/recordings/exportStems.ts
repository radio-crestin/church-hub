import { copyFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

import { getRecording } from './getRecording'
import { trackPath } from './recordingPaths'
import { MixingConflictError } from '../console/mixingErrors'

const safe = (name: string) => name.replace(/[\\/:*?"<>|]/g, '-').trim()

/** Copies each track as "<recording> - 03 Snare.wav" into `folder` (default Downloads/<recording>); the files written. */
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
  const target = folder ?? join(homedir(), 'Downloads', safe(recording.name))
  mkdirSync(target, { recursive: true })
  const files = recording.tracks.map((track) => {
    const file = join(
      target,
      `${safe(recording.name)} - ${basename(track.file)}`,
    )
    copyFileSync(trackPath(recording, track), file)
    return file
  })
  return { folder: target, files }
}
