import type { MixingView } from '../types'

/** The views in the switcher's order; the number keys 1-8 open them. */
export const MIXING_VIEWS: MixingView[] = [
  'mixer',
  'service',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
]

/** The view Mixing opens on (`/mixing` with no `view`): the full desk. */
export const DEFAULT_MIXING_VIEW: MixingView = 'mixer'

export function isMixingView(value: unknown): value is MixingView {
  return MIXING_VIEWS.includes(value as MixingView)
}
