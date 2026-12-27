import { expect, test } from '@playwright/test'

import { cameToItsEnd, testsPerFile } from '../scripts/e2e-shard/testsPerFile'
import { missingTests } from '../scripts/full-run/missingTests'
import { nextLaneCount } from '../scripts/full-run/nextLaneCount'
import { takePart } from '../scripts/full-run/takePart'

/**
 * The full suite before a release (`bun run test:full`) runs in parts, on
 * more lanes while the machine is calm and fewer while others need it. No
 * spec is lost or run twice on the way, and one that didn't report is named.
 */

/** Numbers in [0, 1) that are the same on every run (a linear congruential generator). */
function numbersFrom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31
    return state / 2 ** 31
  }
}

test.describe('the full run', () => {
  test('every spec is in exactly one part, however long each takes and however many lanes are open', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const next = numbersFrom(seed)
      const files = Array.from(
        { length: Math.floor(next() * 300) },
        (_, i) => `spec-${i}.spec.ts`,
      )
      // Some were never measured, some take no time at all.
      const seconds = new Map(
        files
          .filter(() => next() > 0.1)
          .map((file) => [file, next() < 0.2 ? 0 : next() * 250]),
      )
      const queue = [...files]
      const parts: string[][] = []
      while (queue.length > 0) {
        parts.push(takePart(queue, seconds, 1 + Math.floor(next() * 12)))
        expect(parts.at(-1), `seed ${seed}`).not.toHaveLength(0)
      }
      expect(parts.flat(), `seed ${seed}`).toEqual(files)
    }
  })

  test('the lanes end close together, so none is left working alone', () => {
    const seconds = new Map(
      Array.from({ length: 480 }, (_, i) => [`${i}.spec.ts`, 11] as const),
    )
    const queue = [...seconds.keys()]
    // When each lane is free again: the first one takes the next part.
    const lanes = Array.from({ length: 6 }, () => 0)
    while (queue.length > 0) {
      const part = takePart(queue, seconds, lanes.length)
      lanes[lanes.indexOf(Math.min(...lanes))] += part.length * 11
    }
    expect(Math.max(...lanes) - Math.min(...lanes)).toBeLessThanOrEqual(60)
  })

  test('lanes open while the machine is calm, close while others need it, and stay within the run’s share and the most it may have', () => {
    const cpus = 24
    const limits = { floor: 2, most: 8 }
    const settle = (from: number, idleCpus: number, freeGb: number) => {
      let lanes = from
      for (let look = 0; look < 20; look++) {
        const next = nextLaneCount(lanes, { cpus, idleCpus, freeGb }, limits)
        expect(Math.abs(next - lanes)).toBeLessThanOrEqual(1)
        expect(next).toBeGreaterThanOrEqual(limits.floor)
        expect(next).toBeLessThanOrEqual(limits.most)
        lanes = next
      }
      return lanes
    }
    expect(settle(2, 20, 64)).toBe(8)
    expect(settle(8, 0.5, 64)).toBe(2)
    expect(settle(8, 20, 2)).toBe(2)
    // Enough for what runs, not for one more: nothing changes.
    expect(settle(5, 3, 64)).toBe(5)
  })

  test('a spec whose tests didn’t all report is named', () => {
    const listed = new Map([
      ['whole.spec.ts', 3],
      ['cut-short.spec.ts', 5],
      ['never-ran.spec.ts', 2],
    ])
    const reported = new Map([
      ['whole.spec.ts', 3],
      ['cut-short.spec.ts', 4],
    ])
    expect(missingTests(listed, reported)).toEqual([
      { file: 'cut-short.spec.ts', ran: 4, expected: 5 },
      { file: 'never-ran.spec.ts', ran: 0, expected: 2 },
    ])
  })
  test('a test cut off or never started didn’t report; one skipped on purpose did', () => {
    const ended = (...statuses: string[]) => ({
      results: statuses.map((status) => ({ status })),
    })
    const report = {
      suites: [
        {
          file: 'a.spec.ts',
          specs: [{ tests: [ended('passed'), ended('skipped')] }],
          suites: [
            {
              file: 'a.spec.ts',
              specs: [
                {
                  tests: [ended('failed', 'failed'), ended('failed', 'passed')],
                },
                { tests: [ended('interrupted'), ended()] },
              ],
            },
          ],
        },
      ],
    }
    expect(testsPerFile(report).get('a.spec.ts')).toBe(6)
    expect(testsPerFile(report, cameToItsEnd).get('a.spec.ts')).toBe(4)
  })
})
