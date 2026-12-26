import type { TFunction } from 'i18next'

import { isSameDay } from './isSameDay'
import type { MixLocator } from '../types'

/** What the next marker is called: "Marker 1", "Marker 2"… of the day. */
export function nextMarkerName(markers: MixLocator[], t: TFunction): string {
  const now = Date.now()
  const taken = new Set(
    markers.filter(({ at }) => isSameDay(at, now)).map(({ name }) => name),
  )
  let number = 1
  while (taken.has(t('mixing:changes.markerName', { number }))) number += 1
  return t('mixing:changes.markerName', { number })
}
