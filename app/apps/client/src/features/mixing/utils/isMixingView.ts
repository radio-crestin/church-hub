import type { MixingView } from '../types'

/** Mixer's tabs, in the order they have until someone moves one. */
export const MIXING_VIEWS: MixingView[] = [
  'mixer',
  'agents',
  'recordings',
  'rooms',
  'console',
  'stream',
]

/** The view Mixing opens on (`/mixing` with no `view`): the full desk. */
export const DEFAULT_MIXING_VIEW: MixingView = 'mixer'

export function isMixingView(value: unknown): value is MixingView {
  return MIXING_VIEWS.includes(value as MixingView)
}
