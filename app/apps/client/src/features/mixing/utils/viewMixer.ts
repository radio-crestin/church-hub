import type { MixerKind, MixingView } from '../types'

/**
 * The mixer each view works on: the console in the room, over OSC, or the
 * virtual mixer, Church Hub's processing for the broadcast. Settings and
 * Agents work on both.
 */
export const VIEW_MIXER: Record<MixingView, MixerKind | null> = {
  service: 'console',
  mixer: 'console',
  console: 'console',
  recordings: 'console',
  rooms: 'console',
  stream: 'virtual',
  settings: null,
  agents: null,
}
