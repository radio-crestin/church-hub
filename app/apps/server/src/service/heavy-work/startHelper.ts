import os from 'node:os'

import { HEAVY_JOB_FLAG } from './heavyJobFlag'
import type { FromHelper, ToHelper } from './types'
import { isCompiledSidecar } from '../../utils/isCompiledSidecar'
import { createLogger } from '../../utils/logger'

const logger = createLogger('heavy-work')

/** A helper that was told to end and hasn't by then is stopped. */
const END_WITHIN_MS = 3000

export interface Helper {
  pid: number
  send(message: ToHelper): void
  /** Ends it once it has let go of the database. */
  end(): void
  /** Stops it at once, whatever it does. */
  stop(): void
  /** Resolves when the process is gone, with how it ended. */
  exited: Promise<string>
  onMessage: (message: FromHelper) => void
}

/** A start that is worth a line in the log: the server waits for the system. */
const SLOW_START_MS = 50

/**
 * Starts a program that gives way to all others, with every thread it has and
 * from its first instant: on a computer with few cores, what a helper loads
 * and its garbage collector would hold the slides. Windows has none
 * (givesWay).
 */
const NICE = process.platform === 'win32' ? null : Bun.which('nice')

/**
 * A step below the server's own, which may be low itself: what Windows' Task
 * Scheduler starts is below normal already.
 */
function lowerPriority(): number {
  const { PRIORITY_BELOW_NORMAL, PRIORITY_LOW } = os.constants.priority
  return os.getPriority() < PRIORITY_BELOW_NORMAL
    ? PRIORITY_BELOW_NORMAL
    : PRIORITY_LOW
}

function givesWay(pid: number): void {
  if (NICE) return
  try {
    os.setPriority(pid, lowerPriority())
  } catch {
    // Gone already, or not allowed here: it runs like any other program.
  }
}

/**
 * The helper is the server's own program started with a flag of its own; from
 * source, only the flag's file, so the rest of the server isn't read.
 */
function helperCommand(): string[] {
  const program = isCompiledSidecar()
    ? [process.execPath, HEAVY_JOB_FLAG]
    : [
        process.execPath,
        `${import.meta.dir}/helper/heavyJobEntry.ts`,
        HEAVY_JOB_FLAG,
      ]
  return NICE ? [NICE, '-n', '19', ...program] : program
}

/**
 * Starts a process for heavy jobs: unlike a thread, it can always be stopped,
 * and it takes nothing down with it when it crashes.
 */
export function startHelper(): Helper {
  const began = performance.now()
  const child = Bun.spawn(helperCommand(), {
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true,
    serialization: 'advanced',
    ipc: (message: FromHelper) => helper.onMessage(message),
  })
  givesWay(child.pid)
  const took = performance.now() - began
  if (took > SLOW_START_MS) {
    logger.warning(`Starting a helper held the server for ${took.toFixed(0)}ms`)
  }
  const helper: Helper = {
    pid: child.pid,
    send: (message) => child.send(message),
    end: () => {
      child.disconnect()
      const timer = setTimeout(helper.stop, END_WITHIN_MS)
      void child.exited.then(() => clearTimeout(timer))
    },
    stop: () => child.kill('SIGKILL'),
    exited: child.exited.then(
      () => `ended (${child.signalCode ?? `code ${child.exitCode}`})`,
    ),
    onMessage: () => {},
  }
  return helper
}
