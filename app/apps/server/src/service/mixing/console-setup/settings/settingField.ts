import { getSceneSchema } from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../../types'

const XAIR_FX_PAR = /^\/fx\/([1-4])\/par\/(\d\d)$/

/** Where a setting lives in the console's scene: its node line and the field's place on it; null when the scene has no such field. */
export function settingField(
  address: string,
  kind: ConsoleKind,
): { node: string; index: number } | null {
  const fx = kind === 'xair' ? XAIR_FX_PAR.exec(address) : null
  if (fx) return { node: `/fx/${fx[1]}/par`, index: Number(fx[2]) - 1 }
  return getSceneSchema(kind === 'xair' ? 'xair' : 'x32').locate(address)
}
