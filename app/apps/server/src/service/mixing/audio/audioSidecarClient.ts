import { AudioProcessError } from './audioProcessError'
import { type AudioSidecar, spawnAudioSidecar } from './spawnAudioSidecar'
import type { AudioEvent } from './types'
import { readLines } from '../../livestream/stream-engine/process/readLines'
import { mixingLogger } from '../logger'

/** How long the process stays with no stream open and nothing asked before its stdin is closed. */
const IDLE_CLOSE_MS = 30_000
/** A listing on Windows reads every WASAPI input's formats: seconds, not minutes. */
const DEFAULT_TIMEOUT_MS = 30_000

interface Pending {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

interface Running {
  proc: AudioSidecar
  pending: Map<number, Pending>
  /** A stream is open: the process says so with `process.busy`. */
  busy: boolean
  idleTimer: ReturnType<typeof setTimeout> | null
}

let running: Running | null = null
let nextId = 1
const listeners = new Set<(event: AudioEvent) => void>()

function emit(event: AudioEvent): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch (error) {
      mixingLogger.error('An audio event listener failed', {
        event: event.event,
        error: String(error),
      })
    }
  }
}

/** Closes the process's stdin once it holds no stream and waits on nothing; it exits by itself. */
function scheduleIdleClose(run: Running): void {
  if (run.idleTimer) clearTimeout(run.idleTimer)
  run.idleTimer = null
  if (run.busy || run.pending.size > 0) return
  run.idleTimer = setTimeout(() => {
    if (running !== run) return
    mixingLogger.debug('audio: idle, closing the audio process')
    running = null
    run.proc.stdin.end()
  }, IDLE_CLOSE_MS)
  run.idleTimer.unref?.()
}

function onLine(run: Running, line: string): void {
  let message: {
    id?: number
    result?: unknown
    error?: { code: string; message: string }
    event?: string
    /** On `process.busy`. */
    busy?: boolean
  }
  try {
    message = JSON.parse(line)
  } catch {
    mixingLogger.error('audio: a line that is not JSON', { line })
    return
  }
  if (message.event) {
    if (message.event === 'process.busy') run.busy = message.busy === true
    emit(message as AudioEvent)
  } else if (typeof message.id === 'number') {
    const pending = run.pending.get(message.id)
    if (!pending) return
    run.pending.delete(message.id)
    clearTimeout(pending.timer)
    if (message.error) {
      pending.reject(
        new AudioProcessError(message.error.code, message.error.message),
      )
    } else {
      pending.resolve(message.result)
    }
  }
  scheduleIdleClose(run)
}

function start(): Running {
  const proc = spawnAudioSidecar()
  const run: Running = {
    proc,
    pending: new Map(),
    busy: false,
    idleTimer: null,
  }
  void readLines(proc.stdout, (line) => onLine(run, line))
  void proc.exited.then((code) => {
    if (running === run) running = null
    if (run.idleTimer) clearTimeout(run.idleTimer)
    for (const pending of run.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(
        new AudioProcessError(
          'unavailable',
          `The audio process stopped (exit ${code})`,
        ),
      )
    }
    run.pending.clear()
    if (code !== 0)
      mixingLogger.warn('audio: the audio process stopped', { code })
    emit({ event: 'process.exited', code, busy: run.busy })
  })
  return run
}

/**
 * Asks the audio process for `action` (`devices.list`, `record.start`, ...)
 * and resolves with its result; starts it on first use. Rejects with an
 * AudioProcessError: its code says why.
 */
export function audioRequest<T>(
  action: string,
  args: Record<string, unknown> = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  running ??= start()
  const run = running
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      run.pending.delete(id)
      scheduleIdleClose(run)
      reject(
        new AudioProcessError(
          'timeout',
          `The audio process did not answer ${action} in time`,
        ),
      )
    }, timeoutMs)
    run.pending.set(id, {
      resolve: resolve as (r: unknown) => void,
      reject,
      timer,
    })
    if (run.idleTimer) clearTimeout(run.idleTimer)
    run.idleTimer = null
    run.proc.stdin.write(`${JSON.stringify({ id, action, args })}\n`)
    run.proc.stdin.flush()
  })
}

/** Every event the audio process sends, and `process.exited`; returns the unsubscribe. */
export function onAudioEvent(
  listener: (event: AudioEvent) => void,
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The running process's pid, or null when none runs. */
export function audioProcessPid(): number | null {
  return running?.proc.pid ?? null
}
