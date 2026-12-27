import type { MixValue } from '~/features/mixing/types'
import { automationsRequest } from './automationsRequest'
import type { MixerRef, MixTry } from '../types'

/** Sets these values on the mixer for 30 seconds; it goes back by itself. */
export const startTry = (mixer: MixerRef | null, values: MixValue[]) =>
  automationsRequest<MixTry>('/mixer/try', { mixer, values })
