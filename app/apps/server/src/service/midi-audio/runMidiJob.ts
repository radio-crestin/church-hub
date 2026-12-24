import type {
  MidiJob,
  MidiJobResults,
  MidiWorkerAnswer,
  MidiWorkerRequest,
} from './types'
import { isCompiledSidecar } from '../../utils/isCompiledSidecar'

/**
 * How long the worker waits for another file before it ends: it holds the
 * SoundFont in memory, and reading that again takes a second.
 */
const IDLE_MS = 60_000

interface PendingJob {
  resolve: (result: never) => void
  reject: (error: Error) => void
}

let worker: Worker | null = null
let idleTimer: ReturnType<typeof setTimeout> | null = null
let lastId = 0
const pending = new Map<number, PendingJob>()

/**
 * The worker's file. In the compiled sidecar every worker is an entrypoint
 * of its own (scripts/workerEntrypoints.ts), found by its path from src/;
 * from source, it is the file next to this one.
 */
function workerSpecifier(): string | URL {
  return isCompiledSidecar()
    ? './service/midi-audio/midiWorker.ts'
    : new URL('./midiWorker.ts', import.meta.url)
}

function endWorker(error?: Error): void {
  worker?.terminate()
  worker = null
  for (const job of pending.values()) {
    job.reject(error ?? new Error('The MIDI worker ended'))
  }
  pending.clear()
}

function startWorker(): Worker {
  const started = new Worker(workerSpecifier())
  started.onmessage = (event: MessageEvent<MidiWorkerAnswer>) => {
    const answer = event.data
    const job = pending.get(answer.id)
    pending.delete(answer.id)
    if ('error' in answer) job?.reject(new Error(answer.error))
    else job?.resolve(answer.result as never)
    if (pending.size === 0) {
      idleTimer = setTimeout(() => endWorker(), IDLE_MS)
      idleTimer.unref()
    }
  }
  started.onerror = (event) => endWorker(new Error(event.message))
  return started
}

/** Runs a job on the MIDI worker, after the ones already waiting. */
export function runMidiJob<T extends MidiJob>(
  job: T,
): Promise<MidiJobResults[T['type']]> {
  if (idleTimer) clearTimeout(idleTimer)
  worker ??= startWorker()
  lastId += 1
  const request: MidiWorkerRequest = { id: lastId, job }
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject })
    worker?.postMessage(request)
  })
}
