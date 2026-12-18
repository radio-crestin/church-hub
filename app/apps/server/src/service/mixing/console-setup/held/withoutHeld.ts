import type { PlanText } from '../../planText/planText'
import type { Setting } from '../types'

/** The settings no Host FX slot or monitor holds, and the ones they do (left as they are, so the effect or the monitor keeps working). */
export function withoutHeld(
  settings: Setting[],
  held: Map<string, PlanText>,
): { free: Setting[]; left: Array<Setting & { holder: PlanText }> } {
  const free: Setting[] = []
  const left: Array<Setting & { holder: PlanText }> = []
  for (const setting of settings) {
    const holder = held.get(setting.address)
    if (holder) left.push({ ...setting, holder })
    else free.push(setting)
  }
  return { free, left }
}
