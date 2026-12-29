import {
  type ConsoleDriver,
  getSceneSchema,
  type ParameterMetadata,
  WingDriver,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import { type MixerFamily, mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

const lists = new Map<MixerFamily, ParameterMetadata[]>()

const DRIVERS: Record<MixerFamily, new () => ConsoleDriver> = {
  x32: X32Driver,
  xair: XairDriver,
  wing: WingDriver,
}

/** Every parameter the console has (the practice mixer is an X32), with its type, range and unit. */
export function consoleParameters(kind: ConsoleKind): ParameterMetadata[] {
  const key = mixerFamily(kind)
  let list = lists.get(key)
  if (!list) {
    list = new DRIVERS[key]().listParameters().filter((p) => !p.confirm)
    lists.set(key, list)
  }
  return list
}

/** One parameter's type, range and unit; undefined for an address the console doesn't have. */
export function parameterMeta(
  kind: ConsoleKind,
  address: string,
): ParameterMetadata | undefined {
  const meta = getSceneSchema(mixerFamily(kind)).meta(address)
  return meta?.confirm ? undefined : meta
}
