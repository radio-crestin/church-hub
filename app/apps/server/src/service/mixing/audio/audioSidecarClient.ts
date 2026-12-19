import { AudioProcessError } from './audioProcessError'
import { type AudioSidecar, spawnAudioSidecar } from './spawnAudioSidecar'
import type { AudioEvent } from './types'
import { readLines } from '../../livestream/stream-engine/process/readLines'
import { mixingLogger } from '../logger'

/**
 * How long the process stays with no stream open and nothing asked before its
 * stdin is closed (CHURCH_HUB_AUDIO_IDLE_MS, for tests).
 */
const IDLE_CLOSE_MS = Number(process.env.CHURCH_HUB_AUDIO_IDLE_MS) || 30_000
/** How long a closed process has to exit before it is killed (stuck in a driver call). */
const EXIT_GRACE_MS = 5_000
/**
 * The longest line read from the audio process, as its own request bound
 * (serve.rs MAX_LINE_BYTES): an installed plug-in's state travels base64 in
 * one `fx.pluginState` line and can reach megabytes.
 */
const AUDIO_MAX_LINE = 16 << 20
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
/**
 * A process on its way out: the next one waits for it to exit, so two never
 * hold a device at once (an ASIO driver takes only one client).
 */
let closing: Promise<unknown> | null = null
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

/** Ends the process's stdin and waits for it to exit; one that doesn't within EXIT_GRACE_MS is killed. */
function close(run: Running): Promise<unknown> {
  if (running === run) running = null
  run.proc.stdin.end()
  let grace: ReturnType<typeof setTimeout> | undefined
  const exited = Promise.race([
    run.proc.exited,
    new Promise<'stuck'>((resolve) => {
      grace = setTimeout(() => resolve('stuck'), EXIT_GRACE_MS)
    }),
  ]).then((outcome) => {
    clearTimeout(grace)
    if (outcome !== 'stuck') return outcome
    mixingLogger.warn('audio: the audio process did not exit, killing it', {
      pid: run.proc.pid,
    })
    run.proc.kill('SIGKILL')
    return run.proc.exited
  })
  const done = exited.finally(() => {
    if (closing === done) closing = null
  })
  closing = done
  return done
}

/** Closes the process once it holds no stream and waits on nothing for IDLE_CLOSE_MS. */
function scheduleIdleClose(run: Running): void {
  if (run.idleTimer) clearTimeout(run.idleTimer)
  run.idleTimer = null
  if (run.busy || run.pending.size > 0) return
  run.idleTimer = setTimeout(() => {
    if (running !== run) return
    mixingLogger.debug('audio: idle, closing the audio process')
    void close(run)
  }, IDLE_CLOSE_MS)
  run.idleTimer.unref?.()
}

/** The running process, started when none runs, after any closing one has exited. */
async function ensureRunning(): Promise<Running> {
  while (!running && closing) await closing
  running ??= start()
  return running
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
  void readLines(
    proc.stdout,
    (line) => onLine(run, line),
    (length) =>
      mixingLogger.error(
        'audio: a line over 16 MiB from the audio process, dropped',
        {
          length,
        },
      ),
    AUDIO_MAX_LINE,
  )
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
export async function audioRequest<T>(
  action: string,
  args: Record<string, unknown> = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const run = await ensureRunning()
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
    try {
      run.proc.stdin.write(`${JSON.stringify({ id, action, args })}\n`)
      run.proc.stdin.flush()
    } catch (error) {
      // It died before the request reached it (EPIPE): as unavailable as a crash while the request waits.
      clearTimeout(timer)
      run.pending.delete(id)
      mixingLogger.warn('audio: a request could not reach the audio process', {
        action,
        error: String(error),
      })
      reject(
        new AudioProcessError(
          'unavailable',
          `The audio process stopped before ${action} reached it`,
        ),
      )
    }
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
