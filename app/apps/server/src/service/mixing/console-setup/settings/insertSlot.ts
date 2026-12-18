import type { Put } from './put'
import { insertSlotField } from '../planner/stripPaths'
import type { ConsoleModel } from '../types'

/** An FX slot on a strip's insert: X32 post-fader, side L/R ("FX5L"); X Air names the sides A/B ("Fx1A"). */
export function insertSlot(
  model: ConsoleModel,
  strip: string,
  slot: number,
  side: 'L' | 'R',
  set: Put,
): void {
  set(`${strip}/insert/on`, 'ON')
  if (model === 'xair') {
    set(
      `${strip}/${insertSlotField(model)}`,
      `Fx${slot}${side === 'L' ? 'A' : 'B'}`,
    )
    return
  }
  set(`${strip}/insert/pos`, 'POST')
  set(`${strip}/insert/sel`, `FX${slot}${side}`)
}
