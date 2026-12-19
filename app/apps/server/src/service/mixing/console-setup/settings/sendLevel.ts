import { onOff, type Put } from './put'
import type { BusPlan, ConsoleModel } from '../types'

/** A send's level; no level turns it off (X Air sends have no switch: off is -oo). */
export function sendLevel(
  model: ConsoleModel,
  send: string,
  level: number | undefined,
  set: Put,
): void {
  if (model === 'x32') set(`${send}/on`, onOff(level !== undefined))
  set(`${send}/level`, level ?? -90)
}

/** "No send" turns a send off only on a bus the plan made: on a bus that was there (a wired wedge) it stays as it is. */
export function busSendLevel(
  model: ConsoleModel,
  b: BusPlan,
  send: string,
  level: number | undefined,
  set: Put,
): void {
  if (b.keepSends || (level === undefined && b.existing)) return
  sendLevel(model, send, level, set)
}
