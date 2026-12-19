import { emitMixingEvent } from '../../mixingEvents'
import type { BroadcastEvent } from '../types'

/** The newest events kept (started, stopped, setups, console, content, profile, on air, output, playback, errors). */
const KEEP = 2_000
const events: BroadcastEvent[] = []

/** Keeps an event of the broadcast mix (the engine's, or the server's own), the oldest going past KEEP. */
export function addBroadcastEvent(event: BroadcastEvent): void {
  events.push(event)
  if (events.length > KEEP) events.splice(0, events.length - KEEP)
  emitMixingEvent({ type: 'broadcast' })
}

/** The events of the last `minutes`, oldest first. */
export function broadcastEvents(minutes: number): BroadcastEvent[] {
  const since = Date.now() - minutes * 60_000
  return events.filter((e) => e.at >= since)
}
