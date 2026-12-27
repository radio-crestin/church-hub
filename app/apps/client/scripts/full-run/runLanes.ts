import { rmSync } from 'node:fs'
import { availableParallelism } from 'node:os'

import { nextLaneCount } from './nextLaneCount'
import { runPart, stopParts } from './runPart'
import { takePart } from './takePart'
import { watchMachine } from './watchMachine'
import { PORTS_PER_SERVER } from '../../e2e/helpers/server-ports'
import { portsAreFree } from '../test-run/portsAreFree'
import { E2E_DIR } from '../test-run/repoPaths'

const LOOK_EVERY_MS = 10_000
/** About what a lane keeps busy: its test server, its browser, the spec's stand-ins. */
const CPUS_PER_LANE = 3

export interface LanesRun {
  /** Seconds each spec file takes. */
  seconds: ReadonlyMap<string, number>
  /** Specs that time the app: they run last, a round after another; the parts of a round share a machine with room. */
  timed: readonly (readonly RegExp[])[]
  /** How many lanes the run may always use. */
  floor: number
  firstPort: number
  args: string[]
  /** Ends the run early: what is under way stops, nothing more starts. */
  stop: AbortSignal
}

/**
 * Runs every spec file in parts, on lanes: a lane runs one part after
 * another on a test server of its own. It starts with `floor` lanes, opens
 * more while the machine is calm, and closes them (once their part ends) when
 * others need it. Resolves to whether every part passed.
 */
export async function runLanes({
  seconds,
  timed,
  floor,
  firstPort,
  args,
  stop,
}: LanesRun): Promise<boolean> {
  const slowestFirst = [...seconds.keys()].sort(
    (a, b) =>
      (seconds.get(b) ?? 0) - (seconds.get(a) ?? 0) || a.localeCompare(b),
  )
  const rounds = timed.map((parts) =>
    parts
      .map((part) => slowestFirst.filter((file) => part.test(file)))
      .filter((files) => files.length > 0),
  )
  const last = rounds.flat(2)
  const queue = slowestFirst.filter((file) => !last.includes(file))
  const most = Math.max(
    floor,
    Math.floor(availableParallelism() / CPUS_PER_LANE),
  )
  const free = Array.from({ length: most }, (_, lane) => lane)
  const used = new Set<number>()
  const open = new Map<number, Promise<void>>()
  const say = (text: string) => process.stdout.write(`[test] ${text}\n`)
  const noPorts = () => new Error(`no free ports from ${firstPort} on`)
  let passed = true
  let parts = 0
  let tests = 0

  const run = async (lane: number, files: string[]) => {
    const number = ++parts
    const started = Date.now()
    const code = await runPart({
      number,
      files,
      port: firstPort + lane * PORTS_PER_SERVER,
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
      const port = firstPort + lane * PORTS_PER_SERVER
      if (!(await portsAreFree(port))) {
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

  let lanes = floor
  const openLanes = async () => {
    while (open.size < lanes && queue.length > 0) {
      const lane = await takeLane()
      if (lane === undefined) return
      const work = async () => {
        while (queue.length > 0 && open.size <= lanes)
          await run(lane, takePart(queue, seconds, lanes))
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
  const roomNow = watchMachine()
  while (open.size > 0) {
    await Promise.race([
      Promise.all(open.values()),
      new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS)),
    ])
    if (queue.length === 0) continue
    const room = roomNow()
    const next = nextLaneCount(lanes, room, { floor, most })
    if (next !== lanes)
      say(
        `${next} lanes instead of ${lanes}: ${room.idleCpus.toFixed(1)} of ${room.cpus} CPUs idle, ${Math.round(room.freeGb)} GB free`,
      )
    lanes = next
    await openLanes()
  }
  for (const round of rounds) await runRound(round)
  return passed
}
