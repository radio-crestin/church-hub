import { isFinished } from './isFinished'
import { listRecordings } from '../listRecordings'
import type { Recording } from '../types'

/**
 * Recordings to take gains from, newest first: finished, made on this console (any when `consoleId` is null), with a
 * track on at least one of `channels` (all channels when none are given). Recorded here and imported alike.
 */
export function recordingsForGains(
  consoleId: string | null,
  channels: number[] = [],
): Recording[] {
  return listRecordings()
    .filter(isFinished)
    .filter((r) => consoleId === null || r.device.consoleId === consoleId)
    .filter(
      (r) =>
        !channels.length ||
        r.tracks.some((t) => t.channels.some((c) => channels.includes(c))),
    )
    .sort((a, b) =>
      (b.startedAt ?? b.createdAt).localeCompare(a.startedAt ?? a.createdAt),
    )
}
