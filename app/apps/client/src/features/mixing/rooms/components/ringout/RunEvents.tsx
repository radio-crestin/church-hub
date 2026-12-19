import { useTranslation } from 'react-i18next'

import { formatHz } from '../../acoustics/formatHz'
import type { RingOutEvent, RingOutNotRing } from '../../ringout/types'

interface RunEventsProps {
  events: RingOutEvent[]
  /** Peaks that weren't the loop's, greyed with why. */
  notRings?: RingOutNotRing[]
}

const WHY = {
  hum: 'hum',
  'already there': 'alreadyThere',
  'not the loop': 'notTheLoop',
} as const

/** What happened, in order: each ring and its notch, each safety stop, then the peaks that weren't the loop. */
export function RunEvents({ events, notRings = [] }: RunEventsProps) {
  const { t, i18n } = useTranslation('mixing')
  const hz = (value: number) => formatHz(value, i18n.language)
  const db = (value: number) => t('rooms.ringout.db', { db: value })
  if (events.length === 0 && notRings.length === 0) {
    return (
      <p className="text-sm text-fg-hint">
        {t('rooms.ringout.events.nothing')}
      </p>
    )
  }
  return (
    <ul
      className="flex flex-col divide-y divide-line"
      data-testid="room-ringout-events"
    >
      {events.map((event, index) => (
        <li
          // A run's events only grow at the end.
          key={index}
          className="py-1.5 text-sm text-fg tabular-nums"
          data-testid={`room-ringout-event-${event.kind}`}
        >
          {event.kind === 'ring'
            ? t(
                event.deepened
                  ? 'rooms.ringout.events.deepened'
                  : 'rooms.ringout.events.ring',
                {
                  hz: hz(event.hz),
                  db: db(event.atDb),
                  depth: db(event.notch.gainDb),
                },
              )
            : t('rooms.ringout.events.safety', {
                db: db(event.atDb),
                level: event.levelDbfs,
              })}
        </li>
      ))}
      {notRings.map((peak) => (
        <li
          key={`not-${peak.hz}`}
          className="py-1.5 text-sm text-fg-hint tabular-nums"
          data-testid="room-ringout-not-ring"
        >
          {t('rooms.ringout.events.notRing', {
            hz: hz(peak.hz),
            why: t(`rooms.ringout.events.why.${WHY[peak.why]}`),
          })}
        </li>
      ))}
    </ul>
  )
}
