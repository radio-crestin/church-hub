import type { FxUse, InputRole } from '../types'

export interface HostFxSpec {
  name: string
  effect: string
  preset: string
  why: string
}

/**
 * The send effects the computer does better than the console (Host FX,
 * CH-295), in order of what the audience misses most when there is no
 * channel left for a return.
 */
export const HOST_FX_SPECS: Array<[FxUse, HostFxSpec]> = [
  [
    'vocal-plate',
    {
      name: 'Vocal Plate',
      effect: 'plate',
      preset: 'Lead vocal',
      why: "a plate denser and smoother than the console's: 25 ms pre-delay keeps the words clear (Ballad for slow songs)",
    },
  ],
  [
    'vocal-delay',
    {
      name: 'Tempo Delay',
      effect: 'tempo-delay',
      preset: 'Vocal eighth',
      why: "locked to the song's tempo, with darker repeats that duck under the words and bloom in the gaps",
    },
  ],
  [
    'drum-room',
    {
      name: 'Drum Room',
      effect: 'room',
      preset: 'Drum room',
      why: 'a short room with strong early reflections glues the close-miked kit into one space: the whole kit sends to it (snare and toms most, the kick least)',
    },
  ],
]

/** The kit's extra sends to the computer's drum room (snare, toms and percussion already send to the room). */
export const HOST_KIT_SENDS: Partial<Record<InputRole, number>> = {
  kick: -22,
  hihat: -20,
  overhead: -18,
  'drum-room': -20,
}
