import type { EquipmentMic, MicFilter } from '../types'

/** The mics a filter shows: stage or measurement mics, or the ones people added or changed ("mine"). */
export function filterMics(mics: EquipmentMic[], filter: MicFilter) {
  if (filter === 'all') return mics
  if (filter === 'mine') return mics.filter((m) => !m.builtIn)
  return mics.filter((m) => m.purpose === filter)
}
