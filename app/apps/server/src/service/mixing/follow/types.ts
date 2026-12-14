import type { MixValue } from '../types'

/**
 * Where a mix layer applies: `default` always; `scene` while that OBS scene
 * is on air; `song` while that song is on screen. The effective mix is the
 * default, then the scene's and the song's (the song wins). Another trigger
 * (say, the kind of content on screen) is one more scope in LAYER_ORDER.
 */
export type MixLayerScope = 'default' | 'scene' | 'song'

/** The layers' order, the lowest first: a later one wins. */
export const LAYER_ORDER: MixLayerScope[] = ['default', 'scene', 'song']

/** The default mix or an override: only the parameters it sets. */
export interface MixLayer {
  scope: MixLayerScope
  /** '' for the default; the OBS scene's name, or the song's id. */
  key: string
  values: MixValue[]
  /**
   * It changes what the room hears too, not only a bus: a channel's or the
   * main mix's mute or fader (a channel's mute is its `mix/on`, as the old
   * OBS-scene rules switched it).
   */
  affectsRoom: boolean
  /**
   * Its scene or song no longer exists in Church Hub (deleted there). It is
   * kept until removed in Mixing, and applies again if a scene of that name
   * comes back.
   */
  orphaned: boolean
  updatedAt: number
}

/** Where the service is: what decides which overrides are active. */
export interface ServiceMoment {
  obsScene: string | null
  songId: number | null
}

/** A value of the effective mix and the layer it comes from. */
export interface EffectiveMixValue {
  value: MixValue
  scope: MixLayerScope
  key: string
}

/**
 * `following`: the mix follows the service; `paused`: the operator paused it
 * (nothing is applied); `disconnected`: following, but no mixer answers.
 */
export type FollowState = 'following' | 'paused' | 'disconnected'

export interface FollowStatus {
  following: boolean
  state: FollowState
  moment: ServiceMoment
  activeLayers: { scope: MixLayerScope; key: string }[]
  effective: EffectiveMixValue[]
}
