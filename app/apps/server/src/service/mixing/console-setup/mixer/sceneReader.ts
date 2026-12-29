import {
  ABSENT_TOKEN,
  fxFromToken,
  fxParam,
  getSceneSchema,
  parseScene,
} from '@church-hub/mixer-osc'

import { valueOfToken } from '../../console/valueOfToken'
import { mixerFamily } from '../../family/mixerFamily'
import type { ConsoleKind } from '../../types'

/** One parameter of a scene in human units (dB, Hz, "ON"), or undefined when the scene doesn't have it. */
export type SceneRead = (address: string) => string | number | undefined

/**
 * An X Air effect parameter in the units of the effect its slot holds in the
 * scene (a choice as its word), as the driver takes it back; undefined for
 * one the effect doesn't have.
 */
function xairFxValue(
  scene: Map<string, string[]>,
  slot: string,
  par: number,
): string | number | undefined {
  const type = scene.get(`/fx/${slot}`)?.[0]
  const def = type === undefined ? undefined : fxParam(type, par)
  const token = scene.get(`/fx/${slot}/par`)?.[par - 1]
  if (!def || token === undefined) return undefined
  const value = fxFromToken(def, token)
  return def.choice || value === undefined ? token : value
}

/** Reads a console's scene lines by OSC address. */
export function sceneReader(lines: string[], kind: ConsoleKind): SceneRead {
  const schema = getSceneSchema(mixerFamily(kind))
  const scene = parseScene(lines)
  return (address) => {
    const fx =
      kind === 'xair' ? /^\/fx\/([1-4])\/par\/(\d\d)$/.exec(address) : null
    if (fx) return xairFxValue(scene, fx[1] ?? '', Number(fx[2]))
    const located = schema.locate(address)
    const meta = schema.meta(address)
    const token = located ? scene.get(located.node)?.[located.index] : undefined
    return token === undefined || token === ABSENT_TOKEN || !meta
      ? undefined
      : valueOfToken(address, token, meta)
  }
}

export const isOn = (value: unknown) => value === 'ON'
export const numberOr = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback
export const textOf = (value: unknown) =>
  typeof value === 'string' ? value : ''
