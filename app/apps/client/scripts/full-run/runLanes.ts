import { rmSync } from 'node:fs'

import { isShort, type LaneLimits, nextLaneCount } from './nextLaneCount'
import { runPart, stopParts } from './runPart'
import { leastPartSeconds, takePart } from './takePart'
import { TIMED_SPECS } from './timedSpecs'
import { watchMachine } from './watchMachine'
import { PORTS_PER_SERVER } from '../../e2e/helpers/server-ports'
import { portsAreFree } from '../test-run/portsAreFree'
import { E2E_DIR } from '../test-run/repoPaths'

const LOOK_EVERY_MS = 10_000
/** How long the machine is measured before the first lanes open. */
const FIRST_LOOK_MS = 1_000

export interface LanesRun {
  /** Seconds each spec file takes. */
  seconds: ReadonlyMap<string, number>
  /** A spec file's lines of a `--test-list`: itself, or only some of its tests. */
  linesOf: (file: string) => string[]
  limits: LaneLimits
  firstPort: number
  /** Where the lanes past `ownLanes` count their ports from, if not `firstPort`: the ports after a task's own block are the next task's. */
  sparePort?: number
  /** The first lanes whose ports are the run's own: what still holds them is a leftover, which the test server ends. */
  ownLanes: number
  retries: number
  args: string[]
  /** Ends the run early: what is under way stops, nothing more starts. */
  stop: AbortSignal
}

/**
 * Runs every spec file in parts, on lanes: a lane runs one part after
 * another on a test server of its own. It starts with its share of them, opens
 * more while the machine is calm, and closes them (once their part ends) while
 * it is short of processor time, memory or disk time. The specs that time the app
 * (timedSpecs.ts) come last, a round after another; the parts of a round
 * share a machine with room. Resolves to whether every part passed.
 */
export async function runLanes({
  seconds,
  linesOf,
  limits,
  firstPort,
  sparePort = firstPort,
  ownLanes,
  retries,
  args,
  stop,
}: LanesRun): Promise<boolean> {
  const slowestFirst = [...seconds.keys()].sort(
    (a, b) =>
      (seconds.get(b) ?? 0) - (seconds.get(a) ?? 0) || a.localeCompare(b),
  )
  const rounds = TIMED_SPECS.map((parts) =>
    parts
      .map((part) => slowestFirst.filter((file) => part.test(file)))
      .filter((files) => files.length > 0),
  )
  const last = rounds.flat(2)
  const queue = slowestFirst.filter((file) => !last.includes(file))
  const { least, share, most } = limits
  const total = queue.reduce((sum, file) => sum + (seconds.get(file) ?? 0), 0)
  const leastPart = leastPartSeconds(total, share)
  const free = Array.from({ length: most }, (_, lane) => lane)
  const used = new Set<number>()
  const open = new Map<number, Promise<void>>()
  const say = (text: string) => process.stdout.write(`[test] ${text}\n`)
  const noPorts = () => new Error(`no free ports from ${firstPort} on`)
  const portOf = (lane: number) =>
    (lane < ownLanes ? firstPort : sparePort) + lane * PORTS_PER_SERVER
  let passed = true
  let parts = 0
  let tests = 0

  const run = async (lane: number, files: string[]) => {
    const number = ++parts
    const started = Date.now()
    const code = await runPart({
      number,
      tests: files.flatMap(linesOf),
      port: portOf(lane),
      retries,
      args,
      onTest: (line) =>
        process.stdout.write(`  ${line.replace(' ', `  ${++tests} `)}\n`),
    })
    say(
      `part ${number} (lane ${lane + 1}, ${files.length} files) ${code === 0 ? 'passed' : `FAILED with code ${code}: e2e-parts/part-${number}.log`} in ${Math.round((Date.now() - started) / 1000)} s; ${queue.length} files left`,
    )
    if (code !== 0) passed = false
  }

  stop.addEventListener('abort', () => {
    queue.length = 0
    for (const round of rounds) round.length = 0
    stopParts()
  })

  /** A lane nobody works on, whose ports are free; undefined when there is none. */
  const takeLane = async (): Promise<number | undefined> => {
    while (free.length > 0) {
      const lane = free.shift() as number
      const port = portOf(lane)
      if (lane >= ownLanes && !(await portsAreFree(port))) {
        say(`lane ${lane + 1} stays closed: its ports, from ${port}, are taken`)
        continue
      }
      // A fresh database per run, kept from part to part: seeding takes a while.
      if (!used.has(lane))
        rmSync(`${E2E_DIR}.test-data/server-${port}`, {
          recursive: true,
          force: true,
        })
      used.add(lane)
      return lane
    }
  }

  const roomNow = watchMachine()
  let lanes = share
  if (least < share) {
    await new Promise((resolve) => setTimeout(resolve, FIRST_LOOK_MS))
    if (isShort(roomNow())) {
      lanes = least
      say(`${lanes} lane(s) instead of ${share} for now: the machine is short`)
    }
  }
  const openLanes = async () => {
    while (open.size < lanes && queue.length > 0) {
      const lane = await takeLane()
      if (lane === undefined) return
      const work = async () => {
        while (queue.length > 0 && open.size <= lanes)
          await run(lane, takePart(queue, seconds, lanes, leastPart))
        open.delete(lane)
        free.unshift(lane)
      }
      open.set(lane, Promise.resolve().then(work))
    }
  }

  /** The round's parts, two at once unless the machine had room for one lane only. */
  const runRound = async (parts: string[][]) => {
    const work = async () => {
      if (parts.length === 0) return
      const lane = await takeLane()
      if (lane === undefined) return
      for (let part = parts.shift(); part; part = parts.shift())
        await run(lane, part)
      free.unshift(lane)
    }
    await Promise.all(Array.from({ length: Math.min(lanes, 2) }, work))
    if (parts.length > 0) throw noPorts()
  }

  await openLanes()
  if (open.size === 0 && queue.length > 0) throw noPorts()
  while (open.size > 0) {
    await Promise.race([
      Promise.all(open.values()),
      new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS)),
    ])
    if (queue.length === 0) continue
    const room = roomNow()
    const next = nextLaneCount(lanes, room, limits)
    if (next !== lanes)
      say(
        `${next} lane(s) instead of ${lanes}: ${room.idleCpus.toFixed(1)} of ${room.cpus} CPUs idle (${room.ownIdleCpus.toFixed(1)} of its own ${room.ownCpus}), ${Math.round(room.freeGb)} GB free, ${Math.round(room.diskStall * 100)}% of the time waiting for the disk`,
      )
    lanes = next
    await openLanes()
  }
  for (const round of rounds) await runRound(round)
  return passed
}
