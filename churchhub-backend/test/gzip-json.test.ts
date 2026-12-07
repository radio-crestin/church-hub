import { describe, expect, test } from 'bun:test'
import { gunzipJson, gzipJson } from '../src/sync/gzipJson'

/** The gzipped bytes as text, to compare with JSON.stringify's. */
async function text(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

const slide = (i: number) => ({
  uuid: `slide-${i}`,
  content: `<p>Îndurare și har, ține-ne „aproape” ${i}</p>`,
  label: i % 2 ? undefined : 'V1',
})

describe('gzipJson', () => {
  test('writes exactly what JSON.stringify writes', async () => {
    const values: unknown[] = [
      {
        schemaVersion: 1,
        seq: 7,
        skipped: undefined,
        songs: [{ uuid: 'a', deletedAt: null }, undefined, { uuid: 'b' }],
        song_slides: Array.from({ length: 3000 }, (_, i) => slide(i)),
        tombstones: [],
        versions: { 'song:a': 3, 'song:b': -4 },
        at: new Date(0),
      },
      {},
      { only: undefined },
      [1, 'two', null],
      'text',
      null,
    ]
    for (const value of values) {
      expect(await text(await gzipJson(value))).toBe(JSON.stringify(value))
    }
  })

  test('reads back with gunzipJson', async () => {
    const snapshot = { seq: 1, song_slides: [slide(1), slide(2)] }
    const bytes = await gzipJson(snapshot)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    expect(await gunzipJson(buffer)).toEqual(JSON.parse(JSON.stringify(snapshot)))
  })

  test('fails on a value JSON.stringify refuses', async () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    await expect(gzipJson({ rows: [cyclic] })).rejects.toThrow()
  })
})
