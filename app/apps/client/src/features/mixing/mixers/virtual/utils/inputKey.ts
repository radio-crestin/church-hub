import type { MixerInput } from '../types'

/** What the tools and the meters call a sound input: its device's id, or `console`. */
export const inputKey = ({ device }: Pick<MixerInput, 'device'>): string =>
  device?.id ?? 'console'
