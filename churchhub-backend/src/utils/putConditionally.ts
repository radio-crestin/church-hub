import { StoreRequestError } from './StoreRequestError'

/** A conditional write that lost: 412, or 409 while another one is in flight. */
export const CONDITION_FAILED = new Set([409, 412])

/** Waits before each new try: the store gets a moment to recover. */
const RETRY_DELAYS_MS = [250, 1_000, 3_000]

export interface ConditionalWrite {
  /** The bytes being written. */
  body: Uint8Array
  /** The ETag the object must still have, or null: it must not exist yet. */
  expected: string | null
  /**
   * One try, sent once (no client retries): the response, a refusal
   * (412/409) included, or a thrown StoreRequestError for any other status.
   */
  attempt: () => Promise<Response>
  /** The object as it is now (its bytes and ETag), or null when there is none. */
  current: () => Promise<{ bytes: Uint8Array; etag: string } | null>
  /** The caller's own signal: once it aborts, nothing is tried again. */
  signal?: AbortSignal
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const bare = (etag: string) => etag.replace(/^"|"$/g, '')

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false
  return true
}

/** A store too busy to take the write: it was not applied (429). */
const notApplied = (error: unknown) =>
  error instanceof StoreRequestError && error.status === 429

/**
 * A try that may have written without our hearing it: the store failed
 * (5xx), or no answer came (a network error, the call's deadline).
 */
const uncertain = (error: unknown) =>
  !(error instanceof StoreRequestError) || error.status >= 500

/**
 * After a try whose outcome is unknown, what the object says: our bytes are
 * there (written, by that try: success with its ETag), the condition still
 * holds (nothing was written: null, send again), or someone else wrote
 * (refused, as a 412 would have said).
 */
async function settle(write: ConditionalWrite): Promise<Response | null> {
  const current = await write.current()
  if (current && sameBytes(current.bytes, write.body)) {
    return new Response(null, { status: 200, headers: { ETag: current.etag } })
  }
  const holds =
    write.expected === null
      ? current === null
      : current !== null && bare(current.etag) === bare(write.expected)
  return holds ? null : new Response(null, { status: 412 })
}

/**
 * A conditional PUT (If-Match / If-None-Match) that never resends blindly.
 * A store that fails a write may have applied it: sent again, the write
 * would be refused by its own first copy, a false conflict. So each try goes
 * once, and after one whose outcome is unknown the object is read first: our
 * own bytes there are success, an unchanged object is tried again, anything
 * else is a refusal. A 429 is tried again as is. Gives up after a few tries
 * by throwing the last error; a refusal comes back as the store's response.
 */
export async function putConditionally(write: ConditionalWrite): Promise<Response> {
  let unknownOutcome = false
  let lastError: unknown
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1])
    write.signal?.throwIfAborted()
    try {
      if (unknownOutcome) {
        const settled = await settle(write)
        if (settled) return settled
        unknownOutcome = false
      }
      const response = await write.attempt()
      if (lastError !== undefined && CONDITION_FAILED.has(response.status)) {
        // Refused after a failed try: that try may be what refused it.
        return (await settle(write)) ?? response
      }
      return response
    } catch (error) {
      if (write.signal?.aborted) throw error
      if (!notApplied(error) && !uncertain(error)) throw error
      lastError = error
      if (uncertain(error)) unknownOutcome = true
    }
  }
  throw lastError
}
