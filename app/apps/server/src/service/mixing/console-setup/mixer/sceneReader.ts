import {
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../../types'

/** One parameter of a scene in human units (dB, Hz, "ON"), or undefined when the scene doesn't have it. */
export type SceneRead = (address: string) => string | number | undefined

/** Reads a console's scene lines by OSC address. */
export function sceneReader(lines: string[], kind: ConsoleKind): SceneRead {
  const schema = getSceneSchema(kind === 'xair' ? 'xair' : 'x32')
  const scene = parseScene(lines)
  return (address) => {
    const located = schema.locate(address)
    const meta = schema.meta(address)
    const token = located ? scene.get(located.node)?.[located.index] : undefined
    return token === undefined || !meta
      ? undefined
      : scnTokenToHuman(token, meta)
  }
}

export const isOn = (value: unknown) => value === 'ON'
export const numberOr = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback
export const textOf = (value: unknown) =>
  typeof value === 'string' ? value : ''
