import { XAIR_INSERT_SLOT } from '@church-hub/mixer-osc'

import { LIMITS } from './modelLimits'
import type { ConsoleModel } from '../types'

export const pad2 = (n: number) => String(n).padStart(2, '0')

/** Strip paths as the console's OSC addresses name them, without the leading slash. */
export const channelStrip = (ch: number) => `ch/${pad2(ch)}`
export const busStrip = (model: ConsoleModel, bus: number) =>
  model === 'x32' ? `bus/${pad2(bus)}` : `bus/${bus}`
export const mainStrip = (model: ConsoleModel) =>
  model === 'x32' ? 'main/st' : 'lr'

/** The insert's slot under a strip: X32 `insert/sel`, X Air `insert/fxslot`. */
export const insertSlotField = (model: ConsoleModel) =>
  model === 'x32' ? 'insert/sel' : XAIR_INSERT_SLOT

/** The send number on a channel (`/ch/NN/mix/<send>`) that feeds a bus, or FX n (X32 its FX bus, X Air its FX send). */
export function sendIndex(
  model: ConsoleModel,
  target: { bus: number } | { fx: number },
): string {
  if ('bus' in target) return pad2(target.bus)
  return model === 'x32'
    ? pad2(LIMITS.x32.fxBuses[target.fx - 1] ?? 0)
    : pad2(LIMITS.xair.buses + target.fx)
}

/** Strips that bring FX slot n back: X32 a stereo pair of FX returns, X Air one stereo return. */
export function fxReturnStrips(model: ConsoleModel, slot: number): string[] {
  return model === 'x32'
    ? [`fxrtn/${pad2(slot * 2 - 1)}`, `fxrtn/${pad2(slot * 2)}`]
    : [`rtn/${slot}`]
}
