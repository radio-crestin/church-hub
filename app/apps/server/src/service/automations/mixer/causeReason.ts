import type { RunCause } from '../types'

/** Why the mixer changed, as its change log says it. */
export function causeReason(cause: RunCause): string {
  switch (cause.kind) {
    case 'scene':
      return `OBS scene: ${cause.scene}`
    case 'song':
      return `Song: ${cause.title}`
    case 'songEnded':
      return 'Song off the screen'
    case 'mixerConnected':
      return 'The mixer connected'
    default:
      return 'The automations changed'
  }
}
