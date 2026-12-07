import type { CloudIdentity } from './cloudIdentityStore'
import { readNoticedSegment } from './readNoticedSegment'
import { afterEach, describe, expect, test } from 'bun:test'
import { parseWireMessage } from '../../live-mesh/parseWireMessage'

/**
 * A write another device announces is read alone only when it is the very
 * next one (T-3044): a notice that skips seqs would have a device skip the
 * writes between for good. No e2e can make a device fall behind while it
 * still hears the notices, so this guards it here.
 */
const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const identity = {
  seq: 10,
  readUrl: 'https://bucket.test/church',
} as CloudIdentity

/** The bucket: every segment readable, each saying the seq its key names. */
function bucket(): string[] {
  const read: string[] = []
  globalThis.fetch = (async (url: string) => {
    read.push(url)
    const seq = Number(/log\/(\d+)\.json\.gz$/.exec(url)?.[1])
    const gzipped = Bun.gzipSync(JSON.stringify({ seq, changes: [] }))
    return new Response(gzipped)
  }) as unknown as typeof fetch
  return read
}

const notice = (prevSeq: number, seq: number, segmentSeq = seq) => ({
  prevSeq,
  seq,
  segment: { seq: segmentSeq, key: `log/${segmentSeq}.json.gz` },
})

describe('a noticed segment', () => {
  test('the very next write is read alone', async () => {
    const read = bucket()
    const found = await readNoticedSegment(identity, notice(10, 11))
    expect(found).toMatchObject({ seq: 11, segment: { seq: 11 } })
    expect(read).toEqual(['https://bucket.test/church/log/11.json.gz'])
  })

  test('one that skips writes is never read: head.json says what to read', async () => {
    const read = bucket()
    for (const skipping of [
      notice(10, 14),
      notice(10, 11, 14),
      notice(9, 11),
      notice(11, 12),
    ]) {
      expect(await readNoticedSegment(identity, skipping)).toBeNull()
    }
    expect(read).toEqual([])
  })
})

describe('a change notice over the mesh', () => {
  const wire = (prevSeq: number, seq: number) =>
    parseWireMessage(
      JSON.stringify({ type: 'changes', ...notice(prevSeq, seq) }),
    )

  test('one write, one seq: taken', () => {
    expect(wire(10, 11)).toMatchObject({ type: 'changes', seq: 11 })
  })

  test('one that skips seqs is no notice', () => {
    expect(wire(10, 14)).toBeNull()
    expect(wire(10, 10)).toBeNull()
  })
})
