import { copyFile, mkdir, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

import { backupAudioDir } from './backupAudioDir'
import { mixingLogger } from '../../logger'
import { listRecordings } from '../listRecordings'
import { trackPath } from '../recordingPaths'

const sizeOf = (file: string) =>
  stat(file).then(
    (info) => info.size,
    () => null,
  )

interface TrackToCopy {
  source: string
  copy: string
  size: number
}

/** The finished recordings' tracks the backup folder doesn't hold yet. */
async function findTracksToCopy(backupDir: string): Promise<TrackToCopy[]> {
  const tracks: TrackToCopy[] = []
  for (const recording of listRecordings()) {
    if (recording.status !== 'done' && recording.status !== 'interrupted')
      continue
    const target = backupAudioDir(backupDir, recording.id)
    for (const track of recording.tracks) {
      const source = trackPath(recording, track)
      const size = await sizeOf(source)
      if (size === null) continue
      const copy = join(target, basename(source))
      if ((await sizeOf(copy)) !== size) tracks.push({ source, copy, size })
    }
  }
  return tracks
}

/**
 * Copies the finished recordings' tracks into the local backup folder, each file once (a track never changes after
 * its recording ends): the notes and analyses travel in the database, the audio only here, and only when chosen.
 * A recording deleted later keeps its copy in the backup. `onProgress` hears the bytes copied, of how many.
 */
export async function backupRecordingAudio(
  backupDir: string,
  onProgress: (done: number, total: number) => void,
): Promise<{ copied: number; bytes: number }> {
  const tracks = await findTracksToCopy(backupDir)
  const total = tracks.reduce((sum, track) => sum + track.size, 0)
  let bytes = 0
  for (const { source, copy, size } of tracks) {
    onProgress(bytes, total)
    await mkdir(dirname(copy), { recursive: true })
    await copyFile(source, copy)
    bytes += size
  }
  const copied = tracks.length
  if (copied) mixingLogger.info('Recordings audio backed up', { copied, bytes })
  return { copied, bytes }
}
