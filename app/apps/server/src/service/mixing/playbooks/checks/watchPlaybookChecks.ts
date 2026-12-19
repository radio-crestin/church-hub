import { CHECK_READERS } from './checkReaders'
import { readPlaybookChecks } from './readPlaybookChecks'
import { emitMixingEvent, onMixingEvent } from '../../mixingEvents'
import type { MixingEvent } from '../../types'

const WATCHED = new Set<MixingEvent['type']>(
  Object.values(CHECK_READERS).flatMap((reader) => reader.events),
)

const snapshot = () =>
  readPlaybookChecks()
    .map((check) => `${check.id}:${check.ok}`)
    .join(',')

/**
 * Reads the checks again after each event that can change one, and tells
 * the app (`playbooks`) only when one turned done or undone: steps tick from
 * the app's own events, never by polling. Returns the unsubscribe.
 */
export function watchPlaybookChecks(): () => void {
  let last = snapshot()
  return onMixingEvent((event) => {
    if (!WATCHED.has(event.type)) return
    const now = snapshot()
    if (now === last) return
    last = now
    emitMixingEvent({ type: 'playbooks' })
  })
}
