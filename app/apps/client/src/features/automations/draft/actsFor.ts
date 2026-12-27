import type { Act, Draft } from './types'

/** What can be done at the moment chosen. */
export function actsFor({ when, event }: Draft): Act[] {
  switch (when) {
    case 'scene':
      return ['mixer', 'presentation', 'presentationStop']
    case 'song':
    case 'always':
      return ['mixer']
    case 'content':
      return ['scene']
    case 'stream':
      return event === 'stream_started' || event === 'stream_stopped'
        ? ['presentation', 'presentationStop', 'scene']
        : ['presentation', 'presentationStop']
    case 'time':
    case 'start':
      return ['presentation']
    case null:
      return []
  }
}
