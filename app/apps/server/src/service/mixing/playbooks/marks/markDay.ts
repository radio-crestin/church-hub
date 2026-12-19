import { localDate } from '../../stage/localDate'
import type { PlaybookCadence } from '../types'

/** Marks of a playbook set up once never expire. */
export const ONCE = 'once'

/**
 * The day a playbook's marks belong to: today, the coming Sunday (today on
 * a Sunday) for a weekly one, or ONCE.
 */
export function markDay(
  cadence: PlaybookCadence | undefined,
  now = new Date(),
): string {
  if (cadence === 'once') return ONCE
  if (cadence !== 'week') return localDate(now)
  const sunday = new Date(now)
  sunday.setDate(now.getDate() + ((7 - now.getDay()) % 7))
  return localDate(sunday)
}
