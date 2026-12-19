import type { S3Op } from './fake-s3'
import { round } from './sidecar-probe'

/** What the backend did to its bucket over a stretch of time. */
export interface BucketUse {
  seconds: number
  /** Every request, per minute. */
  opsPerMin: number
  /** PUTs, DELETEs and multipart requests, per minute. */
  writesPerMin: number
  /** The bytes those writes sent, in KB per minute. */
  writtenKbPerMin: number
  /** Writes per minute by what they wrote (`sync-state`, `live`, ...). */
  writesByPrefix: Record<string, number>
  /** Requests per minute by `<kind> <prefix>`. */
  opsByKey: Record<string, number>
}

const WRITES = new Set(['PUT', 'DELETE', 'MULTIPART'])

/** The key's first folder, its bucket left out: `/b/live/x.bin` → `live`. */
const prefixOf = (path: string) => path.split('/')[2] ?? ''

/** The bucket requests between `from` and `to` (epoch ms), per minute. */
export function bucketUse(ops: S3Op[], from: number, to: number): BucketUse {
  const seconds = (to - from) / 1000
  const perMin = (n: number) => round((n / seconds) * 60)
  const within = ops.filter((op) => op.at >= from && op.at < to)
  const writes = within.filter((op) => WRITES.has(op.kind))
  const count = (keys: string[]) => {
    const counts: Record<string, number> = {}
    for (const key of keys) counts[key] = (counts[key] ?? 0) + 1
    return Object.fromEntries(
      Object.entries(counts).map(([key, n]) => [key, perMin(n)]),
    )
  }
  return {
    seconds: round(seconds),
    opsPerMin: perMin(within.length),
    writesPerMin: perMin(writes.length),
    writtenKbPerMin: perMin(
      writes.reduce((sum, op) => sum + op.bytes, 0) / 1024,
    ),
    writesByPrefix: count(writes.map((op) => prefixOf(op.path))),
    opsByKey: count(within.map((op) => `${op.kind} ${prefixOf(op.path)}`)),
  }
}
