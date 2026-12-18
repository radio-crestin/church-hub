import { availableParallelism, loadavg } from 'node:os'

/** About what one worker keeps busy: its test server, its browser, the spec's stand-ins. */
const CPUS_PER_WORKER = 3
const MAX_AUTO_WORKERS = 4

/**
 * How many workers (each with its own test server) the run gets:
 * SF_TEST_WORKERS (Superfactory's machine-wide test queue hands it out),
 * else E2E_WORKERS, else what the machine's idle CPUs carry (at most 4,
 * at least 1), so a busy machine gets one browser fleet, not one per task.
 * Windows reports no load average: there it is half the CPUs.
 */
export function e2eWorkers(): number {
  const given = Number(process.env.SF_TEST_WORKERS || process.env.E2E_WORKERS)
  if (given >= 1) return Math.floor(given)
  const cpus = availableParallelism()
  const idle = cpus - (loadavg()[0] ?? 0)
  return Math.max(
    1,
    Math.min(
      MAX_AUTO_WORKERS,
      Math.floor(cpus / 2),
      Math.floor(idle / CPUS_PER_WORKER),
    ),
  )
}
