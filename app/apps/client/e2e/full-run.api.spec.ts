import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { availableParallelism, cpus } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { freePort } from './helpers/free-port'
import { fullRunPort } from './helpers/full-run-port'
import { PORT_OFFSETS, PORTS_PER_SERVER } from './helpers/server-ports'
import { TASK_PORT_BASE } from './helpers/task-port-block'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { cameToItsEnd, testsPerFile } from '../scripts/e2e-shard/testsPerFile'
import { missingTests } from '../scripts/full-run/missingTests'
import {
  type LaneLimits,
  type MachineRoom,
  nextLaneCount,
} from '../scripts/full-run/nextLaneCount'
import { leastPartSeconds, takePart } from '../scripts/full-run/takePart'
import { watchMachine } from '../scripts/full-run/watchMachine'
import { linesPerFile } from '../scripts/test-run/linesPerFile'
import { CLIENT_DIR } from '../scripts/test-run/repoPaths'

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

  test('a run too short for long parts still gives every lane one', () => {
    for (const [files, lanes] of [
      [17, 6],
      [6, 6],
      [40, 8],
      [5, 2],
    ] as const) {
      const names = Array.from({ length: files }, (_, i) => `${i}.spec.ts`)
      const seconds = new Map(names.map((name) => [name, 3]))
      const least = leastPartSeconds(files * 3, lanes)
      const queue = [...names]
      for (let lane = 1; lane <= lanes; lane++)
        expect(
          takePart(queue, seconds, lanes, least),
          `${files} files, lane ${lane} of ${lanes}`,
        ).not.toHaveLength(0)
    }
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
    // Its own lane keeps most of its CPUs busy; the squeeze has passed.
    expect(settle(1, { ...room, idleCpus: 9, ownIdleCpus: 0.5 }, limits)).toBe(
      2,
    )
    expect(settle(1, { ...room, idleCpus: 1, ownIdleCpus: 2 }, limits)).toBe(2)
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

  test('tasks close to each other never share a port, with every lane open and the extra servers its specs start', () => {
    const LANES = 14
    const listener = [...Object.values(PORT_OFFSETS), 0]
    // An extra server's, and the stand-ins the specs put beside it.
    const extra = Array.from({ length: 11 }, (_, i) => 600 + i)
    const portsOf = (task: number) => {
      const saved = { ...process.env }
      delete process.env.TEST_PORT
      process.env.SUPERFACTORY_TASK = `T-${task}`
      const first = fullRunPort()
      Object.assign(process.env, saved)
      if (!saved.SUPERFACTORY_TASK) delete process.env.SUPERFACTORY_TASK
      return Array.from({ length: LANES }, (_, lane) =>
        [...listener, ...extra].map(
          (offset) => first + lane * PORTS_PER_SERVER + offset,
        ),
      ).flat()
    }
    const owner = new Map<number, number>()
    for (let task = 430; task < 478; task++)
      for (const port of portsOf(task)) {
        expect(owner.get(port) ?? task, `port ${port}`).toBe(task)
        expect(port).toBeLessThan(TASK_PORT_BASE)
        owner.set(port, task)
      }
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

/** A test's body that notes when it ran, so the order and the overlaps can be read afterwards. */
const NOTE = `
import { appendFileSync } from 'node:fs'
import { basename } from 'node:path'
import type { TestInfo } from '@playwright/test'
export async function note({}, { file, title }: TestInfo) {
  const from = Date.now()
  await new Promise((resolve) => setTimeout(resolve, 300))
  appendFileSync(process.env.NOTES as string, JSON.stringify({ file: basename(file), name: title, from, to: Date.now() }) + '\\n')
}
`

const RUN = `
import { listSpecTests } from './scripts/e2e-shard/listSpecTests'
import { PARTS_DIR } from './scripts/full-run/partsDir'
import { runInParts } from './scripts/full-run/runInParts'
import { CLIENT_DIR } from './scripts/test-run/repoPaths'
import { mkdirSync } from 'node:fs'
mkdirSync(PARTS_DIR + 'blobs', { recursive: true })
const listed = listSpecTests(CLIENT_DIR, ['--test-list', 'listed.txt'])
const some = ['some.spec.ts › one', 'some.spec.ts › three']
const passed = await runInParts({
  listed,
  seconds: new Map([...listed.keys()].map((file) => [file, 40])),
  linesOf: (file) => (file === 'some.spec.ts' ? some : [file]),
  limits: { least: 2, share: 2, most: 2 },
  firstPort: Number(process.env.FIRST_PORT),
  ownLanes: 2,
  retries: 0,
  args: [],
})
process.exit(passed ? 0 : 1)
`

test.describe('a small suite run in parts', () => {
  const TIMED = ['mixing-meter-latency.spec.ts', 'resource-budgets.spec.ts']
  const ALONE = 'slides-under-heavy-work.api.spec.ts'
  let dir: string
  test.beforeEach(() => {
    dir = makeTempDir('church-hub-e2e-run-in-parts-')
  })
  test.afterEach(() => removeTempDir(dir))

  /** Runs `specs` (file → its tests' code) with the real scripts, in a folder of their own. */
  async function runSuite(specs: Record<string, string>) {
    mkdirSync(join(dir, 'e2e'))
    for (const part of ['scripts', 'e2e/helpers', 'e2e/shard-durations.json'])
      cpSync(join(CLIENT_DIR, part), join(dir, part), { recursive: true })
    symlinkSync(
      join(CLIENT_DIR, '../../node_modules'),
      join(dir, 'node_modules'),
      'junction',
    )
    writeFileSync(
      join(dir, 'playwright.config.ts'),
      "export default { testDir: './e2e', projects: [{ name: 'api' }] }",
    )
    writeFileSync(join(dir, 'e2e/note.ts'), NOTE)
    for (const [file, code] of Object.entries(specs))
      writeFileSync(
        join(dir, 'e2e', file),
        `import { test } from '@playwright/test'\nimport { note } from './note'\n${code}\n`,
      )
    writeFileSync(
      join(dir, 'listed.txt'),
      Object.keys(specs)
        .flatMap((file) =>
          file === 'some.spec.ts'
            ? ['some.spec.ts › one', 'some.spec.ts › three']
            : [file],
        )
        .join('\n'),
    )
    writeFileSync(join(dir, 'run.ts'), RUN)
    const notes = join(dir, 'notes.jsonl')
    // Not this run's own worker and reports.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) =>
          !/^TEST_(WORKER|PARALLEL)_INDEX$|^PLAYWRIGHT_\w+_OUTPUT_/.test(key),
      ),
    )
    const run = spawnSync('bun', ['run.ts'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...env, NOTES: notes, FIRST_PORT: String(await freePort()) },
    })
    const ran = existsSync(notes)
      ? readFileSync(notes, 'utf8')
          .trim()
          .split('\n')
          .map(
            (line) =>
              JSON.parse(line) as {
                file: string
                name: string
                from: number
                to: number
              },
          )
      : []
    return { code: run.status, output: run.stdout + run.stderr, ran }
  }

  test('each test asked for runs once, and those that time the app only after all the others', async () => {
    const { code, output, ran } = await runSuite({
      [ALONE]: "test('heavy', note)",
      [TIMED[0] as string]: "test('meters', note)",
      [TIMED[1] as string]: "test('budget', note)",
      'a.spec.ts': "test('one', note); test('two', note)",
      'b.spec.ts': "test('one', note)",
      'c.spec.ts': "test('one', note)",
      'some.spec.ts':
        "test('one', note); test('two', note); test('three', note)",
    })
    expect(code, output).toBe(0)
    expect(ran.map(({ file, name }) => `${file} ${name}`).sort()).toEqual([
      'a.spec.ts one',
      'a.spec.ts two',
      'b.spec.ts one',
      'c.spec.ts one',
      'mixing-meter-latency.spec.ts meters',
      'resource-budgets.spec.ts budget',
      'slides-under-heavy-work.api.spec.ts heavy',
      'some.spec.ts one',
      'some.spec.ts three',
    ])
    const of = (files: string[]) =>
      ran.filter(({ file }) => files.includes(file))
    const others = ran.filter(({ file }) => ![...TIMED, ALONE].includes(file))
    const lastEnd = (tests: typeof ran) => Math.max(...tests.map((t) => t.to))
    const firstStart = (tests: typeof ran) =>
      Math.min(...tests.map((t) => t.from))
    expect(firstStart(of(TIMED))).toBeGreaterThanOrEqual(lastEnd(others))
    expect(firstStart(of([ALONE]))).toBeGreaterThanOrEqual(lastEnd(of(TIMED)))
  })

  test('a part whose Playwright dies fails the run and names its spec', async () => {
    const { code, output } = await runSuite({
      'a.spec.ts': "test('one', note)",
      'dies.spec.ts':
        "test('one', () => process.kill(process.ppid, 'SIGKILL')); test('two', note)",
    })
    expect(code, output).toBe(1)
    expect(output).toContain('dies.spec.ts reported 0 of its 2 tests')
    expect(output).not.toContain('a.spec.ts reported')
  })
})
