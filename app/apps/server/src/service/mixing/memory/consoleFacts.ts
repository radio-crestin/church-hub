import type { SavedConsole } from '../consoles/types'
import { getActiveConsole } from '../tools/getActiveConsole'

const KIND_NAMES = {
  x32: 'Behringer X32 / Midas M32',
  xair: 'Behringer X Air (XR12/16/18) / Midas MR18',
  wing: 'Behringer WING (full-size, Compact or Rack)',
  practice: 'Practice mixer (an offline X32 built into Church Hub)',
}

/** "The mixer": what Church Hub knows of a saved console, and what it says about itself while connected. */
export function consoleFacts(saved: SavedConsole): string {
  const { console: active, status } = getActiveConsole()
  const live =
    active?.id === saved.id && status.state === 'connected'
      ? status.console
      : null
  return [
    `- Name in Church Hub: ${saved.name}`,
    `- Model: ${[live?.model, KIND_NAMES[saved.kind]].filter(Boolean).join(' · ')}`,
    live?.firmware && `- Firmware: ${live.firmware}`,
    live?.name && `- Network name: ${live.name}`,
    saved.kind !== 'practice' &&
      `- Address: ${saved.host}, OSC port ${saved.port}`,
    `- Connected now: ${live ? 'yes' : 'no'}`,
  ]
    .filter(Boolean)
    .join('\n')
}
