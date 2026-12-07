import type { Bucket } from './createBucket'

/** Deletes per call, so one request stays well under subrequest limits. */
const MAX_DELETES = 200

/** The seq a `log/<seq>-…` or `snap/<seq>-…` key was written at. */
function seqOf(key: string): number | null {
  const match = key.match(/\/(log|snap)\/(\d+)-[^/]+$/)
  return match ? Number(match[2]) : null
}

/**
 * Deletes what readers no longer need under `prefix`: snapshots older than
 * `snapshotsBefore` (the previous one stays, for a reader still holding
 * the previous head.json), and segments up to `segmentsUpTo` (the history
 * and the segments after the previous snapshot stay), lost writes'
 * segments included. Returns how many objects were deleted (the rest go
 * next time).
 */
export async function pruneObjects(
  bucket: Bucket,
  prefix: string,
  { snapshotsBefore, segmentsUpTo }: { snapshotsBefore: number; segmentsUpTo: number }
): Promise<number> {
  const stale = (await bucket.list(`${prefix}/`)).filter((key) => {
    const seq = seqOf(key)
    if (seq === null) return false
    return key.includes('/snap/') ? seq < snapshotsBefore : seq <= segmentsUpTo
  })
  for (const key of stale.slice(0, MAX_DELETES)) await bucket.delete(key)
  return Math.min(stale.length, MAX_DELETES)
}
