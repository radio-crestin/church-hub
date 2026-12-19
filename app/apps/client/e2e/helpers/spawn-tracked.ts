import { type ChildProcess, type SpawnOptions, spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { killProcessTree } from './kill-process-tree'
import { processStart } from './process-start'
import { e2eRunDir } from './run-dir'
import { BASE_PORT } from '../../playwright.config'

/** What a run folder keeps of each process its specs started and still run. */
export interface TrackedProcessRecord {
  pid: number
  /** processStart() when it was spawned. */
  start: string
  /** The run's TEST_PORT: only a run on the same port block reaps it. */
  basePort: number
  command: string
}

/** Where a run folder keeps those records, one file per process. */
export function trackedProcessesDir(runDir: string): string {
  return join(runDir, 'processes')
}

const running = new Set<ChildProcess>()

// A worker exits once its tests and fixtures are done, failed or timed out:
// whatever a spec started and never stopped (a beforeAll that timed out while
// a server booted) dies with it.
process.on('exit', () => {
  for (const child of running) if (child.pid) killProcessTree(child.pid)
})

/**
 * spawn() for any process a spec or helper starts and must not outlive it.
 * The process gets a group of its own (macOS, Linux), so a stop kills what it
 * started too (killAndWait), and is tracked from the moment it is spawned:
 * the worker's exit kills it, and its record in the run folder lets
 * globalTeardown, or the next run's globalSetup after a run was killed, kill
 * it when the worker could not (reap-leftover-processes.ts).
 */
export function spawnTracked(
  command: string,
  args: string[],
  options: SpawnOptions,
): ChildProcess {
  const child = spawn(command, args, {
    ...options,
    detached: process.platform !== 'win32',
  })
  // No pid: it never started, and its 'error' event says why.
  if (child.pid === undefined) return child
  running.add(child)
  // One short line, for the log of whoever reaps it.
  const line = [command, ...args].join(' ').replace(/\s+/g, ' ').slice(0, 200)
  const record = recordProcess(child.pid, line)
  child.once('exit', () => {
    running.delete(child)
    rmSync(record, { force: true })
  })
  return child
}

function recordProcess(pid: number, command: string): string {
  const dir = trackedProcessesDir(e2eRunDir())
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${pid}.json`)
  const record: TrackedProcessRecord = {
    pid,
    start: processStart(pid) ?? '',
    basePort: BASE_PORT,
    command,
  }
  writeFileSync(file, JSON.stringify(record))
  return file
}
