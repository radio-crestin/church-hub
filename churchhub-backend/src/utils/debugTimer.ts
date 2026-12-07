/** Times the steps of one call; logs them at the end, only at LOG_LEVEL=debug. */
export interface DebugTimer {
  /** Notes that `step` is done, at the time since the start (steps may run side by side). */
  mark(step: string): void
  /** Logs every step and the total. */
  done(): void
}

const silent: DebugTimer = { mark: () => {}, done: () => {} }

/**
 * A timer for `label` (no ids or secrets in it: the log keeps it), a
 * no-op unless LOG_LEVEL is `debug`.
 */
export function debugTimer(env: { LOG_LEVEL?: string }, label: string): DebugTimer {
  if (env.LOG_LEVEL?.trim().toLowerCase() !== 'debug') return silent
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)
  const steps: string[] = []
  return {
    mark: (step) => void steps.push(`${step} @${elapsed()}ms`),
    done: () => console.debug(`[timing] ${label}: ${[...steps, `total ${elapsed()}ms`].join(', ')}`),
  }
}
