import {
  getSceneSchema,
  type ParameterMetadata,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../types'

const lists = new Map<'x32' | 'xair', ParameterMetadata[]>()

const family = (kind: ConsoleKind) => (kind === 'xair' ? 'xair' : 'x32')

/** Every parameter the console has (the practice mixer is an X32), with its type, range and unit. */
export function consoleParameters(kind: ConsoleKind): ParameterMetadata[] {
  const key = family(kind)
  let list = lists.get(key)
  if (!list) {
    list = (key === 'xair' ? new XairDriver() : new X32Driver())
      .listParameters()
      .filter((p) => !p.confirm)
    lists.set(key, list)
  }
  return list
}

/** One parameter's type, range and unit; undefined for an address the console doesn't have. */
export function parameterMeta(
  kind: ConsoleKind,
  address: string,
): ParameterMetadata | undefined {
  const meta = getSceneSchema(family(kind)).meta(address)
  return meta?.confirm ? undefined : meta
}
