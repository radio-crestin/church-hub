import type { SyncRun } from '../types'

/** A test as tools show it: without what it keeps to put OBS back, with one line per camera. */
export function summarizeRun(run: SyncRun | null) {
  if (!run) return null
  const { restore: _restore, ...shown } = run
  const summary = run.results?.map((r) =>
    r.problem
      ? `${r.name}: not measured: ${r.problem}`
      : `${r.name}: picture ${Math.abs(r.delayMs)} ms ${r.delayMs >= 0 ? 'after' : 'before'} the sound (${r.pairs}/${r.expected} flashes, ±${r.jitterMs} ms, ${r.confidence} confidence)`,
  )
  return { ...shown, ...(summary && { summary }) }
}
