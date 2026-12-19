import { emitMixingEvent } from '../../mixingEvents'
import type { RenderState } from '../types'

const IDLE: RenderState = {
  state: 'idle',
  progress: 0,
  recordingId: null,
  report: null,
  error: null,
  out: null,
}

/** The pages hear of a render's progress at most this often. */
const PROGRESS_EVERY_MS = 1000

let render: RenderState = IDLE
let progressSentAt = 0

export const renderState = (): RenderState => render

/** A render started on a recording, writing into `out`. */
export function renderStarted(recordingId: string, out: string): void {
  render = { ...IDLE, state: 'running', recordingId, out }
  progressSentAt = 0
  emitMixingEvent({ type: 'broadcast' })
}

/** How far the running render got, 0-1. */
export function renderProgressed(progress: number): void {
  if (render.state !== 'running') return
  render = { ...render, progress }
  const now = Date.now()
  if (now - progressSentAt < PROGRESS_EVERY_MS) return
  progressSentAt = now
  emitMixingEvent({ type: 'broadcast' })
}

/** The render finished with its report, or failed; nothing when none runs. */
export function renderEnded(report: unknown, error: string | null): void {
  if (render.state !== 'running') return
  render = error
    ? { ...render, state: 'failed', error }
    : { ...render, state: 'done', progress: 1, report }
  emitMixingEvent({ type: 'broadcast' })
}
