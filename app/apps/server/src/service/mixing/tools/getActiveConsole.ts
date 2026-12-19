import { listConsoles } from './listConsoles'
import type { SavedConsole } from '../consoles/types'
import type { MixingStatus } from '../types'

/** The chosen console, saved, with its connection's state. AI Mixing: get_active_device. */
export function getActiveConsole(): {
  console: SavedConsole | null
  status: MixingStatus
} {
  const { consoles, status } = listConsoles()
  const active = consoles.find((c) => c.active)
  if (!active) return { console: null, status }
  const { active: _, ...saved } = active
  return { console: saved, status }
}
