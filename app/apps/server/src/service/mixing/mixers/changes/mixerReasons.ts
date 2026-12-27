import type { VirtualMixerSaved } from '../virtual/types'

/**
 * What a virtual mixer's changes made together are logged for: the app shows "<name> on", "<name> off", "<name>
 * removed", in its language; the ready-made mixer's own name is left out, as the app gives it.
 */
export const mixerReason = (
  what: 'on' | 'off' | 'removed',
  { name }: Pick<VirtualMixerSaved, 'name'>,
) => `mixer-${what}:${name ?? ''}`
