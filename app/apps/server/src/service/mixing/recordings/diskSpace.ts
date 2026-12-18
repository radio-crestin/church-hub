import { mkdirSync, statfsSync } from 'node:fs'

import { recordingsDir } from './recordingPaths'

export interface DiskSpace {
  freeBytes: number
  totalBytes: number
  /** How long the free space lasts at the given rate. */
  secondsLeft?: number
}

/** Free space where recordings are written, and how long it lasts at `bytesPerSecond`. */
export function diskSpace(bytesPerSecond?: number): DiskSpace {
  mkdirSync(recordingsDir(), { recursive: true })
  const stats = statfsSync(recordingsDir())
  const freeBytes = stats.bavail * stats.bsize
  return {
    freeBytes,
    totalBytes: stats.blocks * stats.bsize,
    ...(bytesPerSecond && {
      secondsLeft: Math.floor(freeBytes / bytesPerSecond),
    }),
  }
}
