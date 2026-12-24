import {
  holdWatchLease,
  releaseWatchLease,
  type WatchLease,
} from '../changes/watch/watchers'

/**
 * An agent watches the console's own moves (they're logged and streamed)
 * for `seconds`, renewing it to keep on; `seconds` 0 stops. Without a
 * watcher the console's own moves aren't logged (CH-259).
 */
export function watchConsole(
  holder: string,
  seconds: number,
): WatchLease | null {
  if (seconds <= 0) {
    releaseWatchLease(holder)
    return null
  }
  return holdWatchLease(holder, seconds)
}
