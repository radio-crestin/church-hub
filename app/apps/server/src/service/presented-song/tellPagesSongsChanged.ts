import { broadcastSongsChanged } from '../../websocket'

/** Told once the job rests this long, */
const QUIET_MS = 1000
/** or this long after its first songs, while it goes on writing. */
const LATEST_MS = 10_000

let timer: ReturnType<typeof setTimeout> | null = null
let since = 0

/** Has the open pages read their songs again: once for the many of a job. */
export function tellPagesSongsChanged(): void {
  const now = Date.now()
  if (timer) clearTimeout(timer)
  else since = now
  timer = setTimeout(
    () => {
      timer = null
      broadcastSongsChanged()
    },
    Math.max(0, Math.min(QUIET_MS, since + LATEST_MS - now)),
  )
}
