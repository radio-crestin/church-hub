import { KNOWN_SPEAKERS } from './knownSpeakers'
import { MEASUREMENT_MICS } from './measurementMics'
import { STAGE_MICS } from './stageMics'
import type { KnownMic, KnownSpeaker } from './types'

export type KnownEquipment =
  | ({ kind: 'mic' } & KnownMic)
  | ({ kind: 'speaker' } & KnownSpeaker)

/** Every built-in model, read-only: the measurement mics, the stage mic library and the speakers. */
export const BUILT_IN_EQUIPMENT: KnownEquipment[] = [
  ...MEASUREMENT_MICS.map((mic) => ({ kind: 'mic' as const, ...mic })),
  ...STAGE_MICS.map((mic) => ({
    kind: 'mic' as const,
    purpose: 'stage' as const,
    ...mic,
  })),
  ...KNOWN_SPEAKERS.map((speaker) => ({
    kind: 'speaker' as const,
    ...speaker,
  })),
]
