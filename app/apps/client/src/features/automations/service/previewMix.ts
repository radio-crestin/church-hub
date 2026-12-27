import type { MixValue } from '~/features/mixing/types'
import { automationsRequest } from './automationsRequest'
import type { MixerRef, MixPreview } from '../types'

/** What these values would change on the mixer now; nothing is written. */
export const previewMix = (mixer: MixerRef | null, values: MixValue[]) =>
  automationsRequest<MixPreview>('/mixer/preview', { mixer, values })
