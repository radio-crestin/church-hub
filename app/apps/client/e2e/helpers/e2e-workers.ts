import { availableParallelism, loadavg } from 'node:os'

/** About what one worker keeps busy: its test server, its browser, the spec's stand-ins. */
const CPUS_PER_WORKER = 3
const MAX_AUTO_WORKERS = 4

/**
 * A run's own count, once decided, for the processes it starts: each loads
 * the Playwright config again, under another load, and must find the same
 * servers.
 */
export const WORKERS_DECIDED = 'CHURCH_HUB_E2E_WORKERS_DECIDED'

/** A count from the environment, 0 when it holds none. */
const fromEnv = (name: string) => Math.max(0, Number(process.env[name]) || 0)

/**
 * `wanted` workers (at least 1); on a machine already more than half busy,
 * only what its idle CPUs carry. Windows reports no load average: there it
 * is always `wanted`.
 */
function withinLoad(wanted: number): number {
  const cpus = availableParallelism()
  const load = loadavg()[0] ?? 0
  const carried =
    load <= cpus / 2 ? wanted : Math.floor((cpus - load) / CPUS_PER_WORKER)
  return Math.max(1, Math.min(wanted, carried))
}

/**
 * How many workers (each with its own test server) the run gets: the count
 * the run already decided (WORKERS_DECIDED), else what the CPU cores in
 * SF_TEST_WORKERS carry (Superfactory's machine-wide test queue hands them
 * out), else E2E_WORKERS as it is, else half the CPUs (at most 4). The cores
 * and the half are lowered on a busy machine (withinLoad), so it gets one
 * browser fleet, not one per task.
 */
export function e2eWorkers(): number {
  const decided = fromEnv(WORKERS_DECIDED)
  if (decided >= 1) return Math.floor(decided)
  const cores = fromEnv('SF_TEST_WORKERS')
  if (cores >= 1) return withinLoad(Math.floor(cores / CPUS_PER_WORKER))
  const given = fromEnv('E2E_WORKERS')
  if (given >= 1) return Math.floor(given)
  return withinLoad(
    Math.min(MAX_AUTO_WORKERS, Math.floor(availableParallelism() / 2)),
  )
}
