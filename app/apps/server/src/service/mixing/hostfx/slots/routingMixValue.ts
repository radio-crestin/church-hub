import { connectedSession } from '../../console/consoleConnection'
import { parameterMeta } from '../../console/consoleParameters'
import { mixParamOfAddress } from '../../console/mixParamOfAddress'
import type { MixParamValue, MixValue } from '../../types'

/**
 * A routing value by its OSC address as applyTracked takes it. The console
 * may report a choice by its index (`rtnsrc` 12): written by its name.
 */
export function routingMixValue(
  address: string,
  value: string | number | MixParamValue,
): MixValue {
  const meta = parameterMeta(connectedSession().address.kind, address)
  const named =
    meta?.type.kind === 'enum' && typeof value === 'number'
      ? (meta.type.values[value] ?? value)
      : value
  return { ...mixParamOfAddress(address), value: named }
}
