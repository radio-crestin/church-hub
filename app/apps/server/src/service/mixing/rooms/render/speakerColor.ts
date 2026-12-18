import type { SpeakerRole } from '../types'

const ROLE_COLOR: Partial<Record<SpeakerRole, string>> = {
  'main-left': '#d64545',
  'main-right': '#d64545',
  center: '#d64545',
  sub: '#7a3fc0',
  monitor: '#1d9a6c',
  'surround-left': '#c06a1f',
  'surround-right': '#c06a1f',
  fill: '#c06a1f',
}

/** A speaker's colour in the room pictures, by its role. */
export function speakerColor(role: SpeakerRole): string {
  return ROLE_COLOR[role] ?? '#697386'
}
