import type { MixingView } from '../types'

/** The views in the switcher's order; the number keys 1-7 open them. */
export const MIXING_VIEWS: MixingView[] = [
  'service',
  'mixer',
  'changes',
  'recordings',
  'rooms',
  'stream',
  'settings',
]

export function isMixingView(value: unknown): value is MixingView {
  return MIXING_VIEWS.includes(value as MixingView)
}
