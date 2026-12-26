import type { StartOnDays } from '~/features/schedules/types'
import type { MixValue } from '~/features/mixing/types'
import type { AtEnd, MixerRef, TriggerEvent } from '../types'

/** What starts a new automation, as the editor asks it. */
export type When =
  | 'scene'
  | 'song'
  | 'always'
  | 'content'
  | 'stream'
  | 'time'
  | 'start'

/** What it does then. */
export type Act = 'mixer' | 'presentation' | 'presentationStop' | 'scene'

export interface NamedId {
  id: number
  /** Null: deleted since. */
  title: string | null
}

/** Everything the editor asks, whatever was chosen: going back to a choice finds what it had. */
export interface Draft {
  when: When | null
  act: Act | null
  scenes: string[]
  songs: NamedId[]
  content: string | null
  event: Exclude<TriggerEvent, 'scene_selected'> | null
  startOn: StartOnDays
  mixer: MixerRef | null
  values: MixValue[]
  atEnd: AtEnd
  presentation: NamedId | null
  /** The scene switched to. */
  scene: string | null
}
