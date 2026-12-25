import type { BroadcastWriter } from '../../broadcast/changes/types'

/** Whose sound OBS plays: AI Mixing's own source in OBS, or Church Hub's broadcast mix. */
export type ObsSoundSource = 'ai-mixing' | 'church-hub'

/** A source of a scene (or group) in OBS that Church Hub hid, to show exactly it again. */
export interface HiddenItem {
  sceneName: string
  sceneItemId: number
  sourceName: string
}

export interface ObsSoundSaved {
  /** null: nobody chose yet, OBS keeps what it has. */
  source: ObsSoundSource | null
  /** What of the other sounds is hidden in OBS now. */
  hidden: HiddenItem[]
}

/** One sound OBS can play. A new one is started, heard, and only then are the others stopped. */
export interface ObsSoundRoute {
  /** Resolves once OBS plays it; rejects, with all as it was, when it can't. */
  start: (writer: BroadcastWriter) => Promise<void>
  /** Takes it out of what OBS plays; nothing to do when it wasn't in it. */
  stop: (writer: BroadcastWriter) => Promise<void>
}
