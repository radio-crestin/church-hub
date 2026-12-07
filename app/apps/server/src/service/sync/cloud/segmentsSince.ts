import type { ObjectRef } from './objectRef'
import type { Head } from './types'

/**
 * The segments after `since`, every one of them, as head.json lists them
 * (the history included): what a server at `since` reads to catch up.
 * Null when head.json no longer lists them all (too far behind, or a
 * service without history): the snapshot is read instead.
 */
export function segmentsSince(head: Head, since: number): ObjectRef[] | null {
  const bySeq = new Map(
    [...(head.history ?? []), ...head.segments].map((ref) => [ref.seq, ref]),
  )
  const after: ObjectRef[] = []
  for (let seq = since + 1; seq <= head.seq; seq++) {
    const ref = bySeq.get(seq)
    if (!ref) return null
    after.push(ref)
  }
  return after
}
