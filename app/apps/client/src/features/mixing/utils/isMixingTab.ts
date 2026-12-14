import type { MixingTab } from '../types'

export const MIXING_TABS: MixingTab[] = ['service', 'mixer', 'mixes', 'setup']

export function isMixingTab(value: unknown): value is MixingTab {
  return MIXING_TABS.includes(value as MixingTab)
}
