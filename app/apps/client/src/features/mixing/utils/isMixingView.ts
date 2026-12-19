import type { MixingView } from '../types'

/** The views in the switcher's order; the number keys 1-8 open them. */
export const MIXING_VIEWS: MixingView[] = [
  'service',
  'mixer',
  'console',
  'recordings',
  'rooms',
  'stream',
  'settings',
  'agents',
]

export function isMixingView(value: unknown): value is MixingView {
  return MIXING_VIEWS.includes(value as MixingView)
}
