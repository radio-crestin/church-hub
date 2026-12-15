/** A store call that moves little data: HEAD, DELETE, a listing page, a small read. */
export const SHORT_CALL_MS = 30_000
/** A call that may move a whole snapshot or media file: a full GET, a copy, a multipart completion. */
export const LONG_CALL_MS = 120_000
/** The slowest upload a PUT's deadline allows for: 1 MB/s (bytes per ms). */
const MIN_UPLOAD_BYTES_PER_MS = 1_000

/** A PUT's deadline: the short one, plus the time its body takes at the slowest rate allowed. */
export function putDeadlineMs(bytes: number): number {
  return SHORT_CALL_MS + Math.ceil(bytes / MIN_UPLOAD_BYTES_PER_MS)
}

/**
 * The signal one store call runs with: it aborts after `ms` (the response's
 * body included), or as soon as the caller's own `signal` does.
 */
export function storeSignal(ms: number, signal?: AbortSignal): AbortSignal {
  const deadline = AbortSignal.timeout(ms)
  return signal ? AbortSignal.any([signal, deadline]) : deadline
}
