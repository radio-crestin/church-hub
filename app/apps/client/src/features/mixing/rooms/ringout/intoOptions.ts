import type { TFunction } from 'i18next'

import { numberedLabel } from './numberedLabel'
import type { MixState } from '../../types'

/** The mixes a mic can be rung out into: each bus by its name ("Bus 1 · Mon Vox"), then the main. */
export function intoOptions(
  mix: MixState | undefined,
  t: TFunction,
): { value: string; label: string }[] {
  return [
    ...(mix?.buses ?? []).map((bus) => ({
      value: String(bus.number),
      label: numberedLabel('bus', bus.number, bus.name, t),
    })),
    { value: 'main', label: mix?.main.name || t('mixing:strip.main') },
  ]
}
