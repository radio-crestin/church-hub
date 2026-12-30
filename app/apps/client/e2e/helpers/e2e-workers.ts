import { availableParallelism, loadavg } from 'node:os'

/** About what one worker keeps busy: its test server, its browser, the spec's stand-ins. */
export const CPUS_PER_WORKER = 3
const MAX_AUTO_WORKERS = 4

/**
 * A run's own count, once decided, for the processes it starts: each loads
 * the Playwright config again, under another load, and must find the same
 * servers.
 */
export const WORKERS_DECIDED = 'CHURCH_HUB_E2E_WORKERS_DECIDED'

/**
 * GitHub's hosted machines (3 or 4 CPUs) run nothing but the job: the load
 * there is what the job's own build just left behind, and says nothing about
 * room for the tests.
 *
 * The Macs are the smallest, and two at once make each test there about 1.45
 * times as long. The rule: when a run's four Mac parts together have more
 * than 6 tests that passed only on a second try, or one that needed a third,
 * the Mac goes back to 1 (its parts then take about an hour).
 */
const WORKERS_ON_GITHUB = { mac: 2, others: 2 }

/** The CPU cores Superfactory's machine-wide test queue gave the run. */
const QUEUE_CORES = 'SF_TEST_WORKERS'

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
 * the run already decided (WORKERS_DECIDED), else what the CPU cores the
 * queue gave it carry, else E2E_WORKERS as it is, else two on GitHub's
 * machines, else half the CPUs (at most 4). The queue hands out each core once, so its count stands however busy
 * the rest of the machine is; the half is lowered there (withinLoad), so it
 * gets one browser fleet, not one per task.
 */
export function e2eWorkers(): number {
  const decided = fromEnv(WORKERS_DECIDED)
  if (decided >= 1) return Math.floor(decided)
  const cores = fromEnv(QUEUE_CORES)
  if (cores >= 1) return Math.max(1, Math.floor(cores / CPUS_PER_WORKER))
  const given = fromEnv('E2E_WORKERS')
  if (given >= 1) return Math.floor(given)
  if (process.env.GITHUB_ACTIONS === 'true') {
    return WORKERS_ON_GITHUB[process.platform === 'darwin' ? 'mac' : 'others']
  }
  return withinLoad(
    Math.min(MAX_AUTO_WORKERS, Math.floor(availableParallelism() / 2)),
  )
}

/**
 * The fewest workers a run of `workers` goes down to while the machine is
 * short: one when the queue gave it its cores, all of them when the count is
 * somebody's choice or was fitted to the machine already.
 */
export function leastWorkers(workers: number): number {
  const queued = fromEnv(QUEUE_CORES) >= 1 && fromEnv(WORKERS_DECIDED) < 1
  return queued ? 1 : workers
}
