/**
 * How long a page waits for heavy work it asked for (an import, a rebuild).
 * The server watches the work itself, stops it when it hangs and says so, so
 * this is only for a server that is gone.
 */
export const HEAVY_JOB_TIMEOUT_MS = 30 * 60_000
