import type { MixPlace } from './routes/mixInObs'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import type { PlanText } from '../../planText/planText'
import type { HeldSound, SyncSettings } from '../types'

/** Whose sound Church Hub sets in OBS: its virtual mixer's (the broadcast mix), or an input straight from the mixer. */
export type ObsSoundSource = 'church-hub' | 'mixer'

/** A source of a scene (or group) in OBS that Church Hub hid, to show exactly it again. */
export interface HiddenItem {
  sceneName: string
  sceneItemId: number
  sourceName: string
}

/** An input in OBS that Church Hub muted, and for whose sound it did. */
export interface MutedInput {
  name: string
  /** null: for the sound OBS had by itself. */
  for: ObsSoundSource | null
  /** It is the mixer's own sound, not a microphone or a camera. */
  mixer: boolean
}

/** OBS's sound and its sync with the cameras as they were before Church Hub first set its sound. */
export interface ObsBefore {
  at: number
  source: ObsSoundSource | null
  /** The virtual mixer that played then, by its id. */
  mixer?: string
  /** Whether it was on, and where its sound went. */
  mix?: MixPlace
  sounds: { name: string; muted: boolean; offsetMs?: number }[]
  cameras: SyncSettings['cameras']
  held: HeldSound[]
}

export interface ObsSoundSaved {
  /** null: OBS keeps the sound it has of its own. */
  source: ObsSoundSource | null
  /** What of the other sounds is hidden in OBS now. */
  hidden: HiddenItem[]
  /** What of the other sounds is muted in OBS now. */
  muted: MutedInput[]
  /** Chosen while a service was live: switched once it ends. */
  waiting: ObsSoundSource | null
  /** The virtual mixer chosen then, by its id; null: the one that plays. */
  waitingMixer: string | null
  /** Someone was asked whose sound OBS plays, or chose: a new OBS gets none by itself any more. */
  chosen: boolean
  /** Why OBS couldn't get the sound Church Hub was to give it by itself. */
  failed: PlanText | null
  /** What "put OBS back" goes back to; null: Church Hub set no sound in this OBS yet. */
  before: ObsBefore | null
}

/** One sound OBS can play. A new one is started, heard, and only then are the others stopped. */
export interface ObsSoundRoute {
  /** Resolves once OBS plays it; rejects, with all as it was, when it can't. */
  start: (writer: BroadcastWriter, mixerId?: string) => Promise<void>
  /** Takes it out of what OBS plays, now that `playing` is heard; nothing to do when it wasn't in it. */
  stop: (writer: BroadcastWriter, playing: ObsSoundSource) => Promise<void>
}
