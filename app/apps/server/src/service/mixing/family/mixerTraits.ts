import { type MixerFamily, mixerFamily } from './mixerFamily'
import type { ConsoleKind } from '../types'

/**
 * What a mixer has that another may not: the app and the agents' tools show
 * and offer only that. It goes with the mixer's status, so a page never
 * asks which mixer it is, only what it has.
 */
export interface MixerTraits {
  family: MixerFamily
  /** Effect slots, mute groups and the sends of a channel. */
  effects: number
  muteGroups: number
  sends: number
  /** The mains beside the main mix (a WING's Main 2-4). */
  extraMains: number
  /** Its outputs are patched one by one (In/Out). */
  outputs: boolean
  /** Its other meters: inputs, effects, outputs, DCAs. */
  consoleMeters: boolean
  /** Its own settings, such as its clock and network (Preferences). */
  preferences: boolean
  /** The scenes it keeps itself: 64 numbered slots, or the scenes of an open show. */
  ownScenes: 'slots' | 'show' | null
  /** Effects of this computer inserted in its channels over USB. */
  hostFx: boolean
  /** Measuring the room and its speakers with a microphone through it. */
  roomMeasurement: boolean
  /** Setting the whole mixer up for a band. */
  consoleSetup: boolean
}

const TRAITS: Record<MixerFamily, Omit<MixerTraits, 'family'>> = {
  x32: {
    effects: 8,
    muteGroups: 6,
    sends: 16,
    extraMains: 0,
    outputs: false,
    consoleMeters: false,
    preferences: false,
    ownScenes: null,
    hostFx: true,
    roomMeasurement: true,
    consoleSetup: true,
  },
  xair: {
    effects: 4,
    muteGroups: 4,
    sends: 10,
    extraMains: 0,
    outputs: true,
    consoleMeters: true,
    preferences: true,
    ownScenes: 'slots',
    hostFx: true,
    roomMeasurement: true,
    consoleSetup: true,
  },
  // These three rewire a mixer the most: they wait until a real WING has been tried.
  wing: {
    effects: 16,
    muteGroups: 8,
    sends: 16,
    extraMains: 3,
    outputs: true,
    consoleMeters: true,
    preferences: false,
    ownScenes: 'show',
    hostFx: false,
    roomMeasurement: false,
    consoleSetup: false,
  },
}

export function mixerTraits(kind: ConsoleKind): MixerTraits {
  const family = mixerFamily(kind)
  return { family, ...TRAITS[family] }
}
