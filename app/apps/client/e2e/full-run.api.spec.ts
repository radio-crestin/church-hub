import { availableParallelism, cpus } from 'node:os'
import { expect, test } from '@playwright/test'

import { cameToItsEnd, testsPerFile } from '../scripts/e2e-shard/testsPerFile'
import { missingTests } from '../scripts/full-run/missingTests'
import {
  type LaneLimits,
  type MachineRoom,
  nextLaneCount,
} from '../scripts/full-run/nextLaneCount'
import { takePart } from '../scripts/full-run/takePart'
import { watchMachine } from '../scripts/full-run/watchMachine'
import { linesPerFile } from '../scripts/test-run/linesPerFile'

/**
 * A task's tests (`bun run test:affected`) and the full suite before a
 * release (`bun run test:full`) run in parts, on more lanes while the machine is calm and fewer while others need it. No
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

test.describe('a run in parts', () => {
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

  const ROOM = { cpus: 24, ownCpus: 24, freeGb: 64 }
  /** Where the lanes come to rest while the machine stays as it is. */
  const settle = (from: number, room: MachineRoom, limits: LaneLimits) => {
    let lanes = from
    for (let look = 0; look < 20; look++) {
      const next = nextLaneCount(lanes, room, limits)
      expect(Math.abs(next - lanes)).toBeLessThanOrEqual(1)
      expect(next).toBeGreaterThanOrEqual(limits.least)
      expect(next).toBeLessThanOrEqual(limits.most)
      lanes = next
    }
    return lanes
  }

  test('lanes open while the machine is calm, close while others need it, and stay within the fewest and the most it may have', () => {
    const limits = { least: 2, share: 2, most: 8 }
    const idle = (cpus: number) => ({ idleCpus: cpus, ownIdleCpus: cpus })
    expect(settle(2, { ...ROOM, ...idle(20) }, limits)).toBe(8)
    expect(settle(8, { ...ROOM, ...idle(0.5) }, limits)).toBe(2)
    expect(settle(8, { ...ROOM, ...idle(20), freeGb: 2 }, limits)).toBe(2)
    // Enough for what runs, not for one more: nothing changes.
    expect(settle(5, { ...ROOM, ...idle(3) }, limits)).toBe(5)
  })

  test('a run keeps the share the queue gave it beside a busy machine, gives it up only while the machine is short, and takes it back after', () => {
    const limits = { least: 1, share: 2, most: 2 }
    const room = { ...ROOM, ownCpus: 6 }
    // Its own CPUs are full of its own work; others have some to spare.
    expect(settle(2, { ...room, idleCpus: 9, ownIdleCpus: 0.1 }, limits)).toBe(
      2,
    )
    // The rest of the machine is full; its own CPUs are not.
    expect(settle(2, { ...room, idleCpus: 1, ownIdleCpus: 1 }, limits)).toBe(2)
    const full = { ...room, idleCpus: 0.5, ownIdleCpus: 0.1 }
    expect(settle(2, full, limits)).toBe(1)
    expect(
      settle(2, { ...room, idleCpus: 9, ownIdleCpus: 4, freeGb: 2 }, limits),
    ).toBe(1)
    // One more fits its own CPUs again, however busy the others still are.
    expect(settle(1, { ...room, idleCpus: 4, ownIdleCpus: 4 }, limits)).toBe(2)
  })

  test('the machine is measured: its CPUs, the run’s own among them, and its memory', async () => {
    const look = watchMachine()
    await expect.poll(() => look().idleCpus).toBeGreaterThan(0)
    const room = look()
    expect(room.cpus).toBe(cpus().length)
    expect(room.ownCpus).toBe(availableParallelism())
    expect(room.ownIdleCpus).toBeLessThanOrEqual(room.ownCpus)
    expect(room.idleCpus).toBeLessThanOrEqual(room.cpus)
    expect(room.freeGb).toBeGreaterThan(0)
  })

  test('some tests of a file and the whole file never add up to a test run twice', () => {
    const lines = linesPerFile([
      'a.spec.ts',
      'b.spec.ts › one',
      'a.spec.ts › group › two',
      'b.spec.ts › group › two',
      'c.spec.ts › one',
      'c.spec.ts',
    ])
    expect([...lines]).toEqual([
      ['a.spec.ts', ['a.spec.ts']],
      ['b.spec.ts', ['b.spec.ts › one', 'b.spec.ts › group › two']],
      ['c.spec.ts', ['c.spec.ts']],
    ])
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
