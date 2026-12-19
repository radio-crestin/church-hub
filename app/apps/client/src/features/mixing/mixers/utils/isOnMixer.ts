import type { MixChange } from '../../types'

/** Made on this mixer, or before any mixer was named (an older log): an undo writes it back there. */
export const isOnMixer = (change: MixChange, mixerId: string | null) =>
  change.mixer === null || change.mixer.id === mixerId
