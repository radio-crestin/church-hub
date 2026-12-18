import { fxParams } from '@church-hub/mixer-osc'

import { sceneReader } from './mixer/sceneReader'
import { pad2 } from './planner/stripPaths'
import type { Setting } from './types'
import type { ConsoleKind } from '../types'

const FX_TYPE = /^\/fx\/([1-4])\/type$/

/** The slots whose effect type these settings write, on an X Air. */
export function retypedFxSlots(settings: Setting[], kind: ConsoleKind) {
  if (kind !== 'xair') return []
  return settings.flatMap((s) => FX_TYPE.exec(s.address)?.[1] ?? [])
}

/**
 * The changes with, after each X Air effect type they put back, every
 * parameter the backup has for that effect, whether the console differs now
 * or not: loading an effect resets its parameters to the effect's defaults,
 * so those the setup never wrote go back too, in the effect's own units.
 */
export function reloadedFxParams(
  changes: Setting[],
  backup: string[],
  kind: ConsoleKind,
): Setting[] {
  const slots = retypedFxSlots(changes, kind)
  if (slots.length === 0) return changes
  const read = sceneReader(backup, kind)
  const onSlot = (s: Setting) =>
    slots.some((slot) => s.address.startsWith(`/fx/${slot}/par/`))
  const params = slots.flatMap((slot) =>
    fxParams(String(read(`/fx/${slot}/type`))).flatMap((def): Setting[] => {
      const address = `/fx/${slot}/par/${pad2(def.index)}`
      const value = read(address)
      return value === undefined ? [] : [{ address, value }]
    }),
  )
  return [...changes.filter((s) => !onSlot(s)), ...params]
}
