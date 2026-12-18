import type { MixingView } from '../types'

/** The views on the stripe, in its order; the number keys 1-5 open them. Recordings opens from its pane. */
export const MIXING_VIEWS: MixingView[] = [
  'service',
  'mixer',
  'stream',
  'agents',
  'settings',
]

const ALL_VIEWS: MixingView[] = [...MIXING_VIEWS, 'recordings']

export function isMixingView(value: unknown): value is MixingView {
  return ALL_VIEWS.includes(value as MixingView)
}
