import type { AutomationEvent } from './matchesTrigger'
import type { RunCause } from '../automations/types'

/** What happened in OBS, as the Automations history says it. */
export function triggerCause({ event, sceneName }: AutomationEvent): RunCause {
  switch (event) {
    case 'scene_selected':
      return { kind: 'scene', scene: sceneName ?? '' }
    case 'stream_started':
      return { kind: 'streamStarted' }
    case 'stream_stopped':
      return { kind: 'streamStopped' }
    case 'recording_started':
      return { kind: 'recordingStarted' }
    case 'recording_stopped':
      return { kind: 'recordingStopped' }
  }
}
