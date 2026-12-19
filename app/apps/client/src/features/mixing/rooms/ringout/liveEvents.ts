import type { RingOutEvent, RingOutLiveEvent } from './types'

/** A running run's events in the shape a kept run lists them: each ring's frequency on the event. */
export function liveEvents(events: RingOutLiveEvent[]): RingOutEvent[] {
  return events.map((event) =>
    event.kind === 'ring'
      ? {
          kind: 'ring',
          atDb: event.atDb,
          hz: event.candidate.hz,
          notch: event.notch,
          deepened: event.deepened,
        }
      : event,
  )
}
