import type { MixTarget, MixValue } from '~/features/mixing/types'
import { mixTargetKey, mixValueKey } from '~/features/mixing/utils/mixValueKey'
import type { SettingRef } from '../types'

const isSame = (a: SettingRef, b: SettingRef) =>
  mixValueKey(a) === mixValueKey(b)

/** What a draft sets a setting to; undefined: it leaves it as it is. */
export const valueOf = (values: MixValue[], target: MixTarget, param: string) =>
  values.find((value) => isSame(value, { target, param }))?.value

/** The values with this one set, in the place it had. */
export const withValue = (values: MixValue[], next: MixValue) =>
  values.some((value) => isSame(value, next))
    ? values.map((value) => (isSame(value, next) ? next : value))
    : [...values, next]

/** The values without this setting: it stays as it is on the mixer. */
export const withoutValue = (values: MixValue[], gone: SettingRef) =>
  values.filter((value) => !isSame(value, gone))

/** Whether a draft sets anything on this strip's row: its mute or its volume. */
export const setsRowOf = (values: MixValue[], target: MixTarget) =>
  values.some(
    (value) =>
      (value.param === 'on' || value.param === 'level') &&
      mixTargetKey(value.target) === mixTargetKey(target),
  )
