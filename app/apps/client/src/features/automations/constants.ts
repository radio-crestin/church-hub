import type { AutomationType } from './types'

/** Every query of the page starts with this: an `automations_changed` ping reads them again. */
export const AUTOMATIONS_QUERY_KEY = ['automations'] as const

/** Everything Church Hub does by itself, with the switches and pauses. */
export const AUTOMATIONS_LIST_KEY = ['automations', 'list'] as const

/** What is held back on this computer: groups paused, automations off. */
export const AUTOMATIONS_GATE_KEY = ['automations', 'gate'] as const

/** What the automations did, page after page. */
export const AUTOMATION_RUNS_KEY = ['automations', 'runs'] as const

export const AUTOMATION_TYPES: AutomationType[] = [
  'mixer',
  'scenes',
  'presentations',
  'screens',
  'background',
]

/** The key of a mixer automation in the list and the history. */
export const mixerKey = (id: number) => `mixer:${id}`

export const contentSceneKey = (content: string) => `contentScene:${content}`

/** What a presentation does by itself, as the list keys it. */
export const presentationKey = (
  what: 'start' | 'stop' | 'appStart' | 'days' | 'autoplay',
  id: number,
) => `presentation:${what}:${id}`

export const STREAM_START_SCENE = 'streamScene:start'
export const STREAM_STOP_SCENE = 'streamScene:stop'

/** The songs and verses written in the YouTube description. */
export const YOUTUBE_TEXT = 'youtube:chapters'
