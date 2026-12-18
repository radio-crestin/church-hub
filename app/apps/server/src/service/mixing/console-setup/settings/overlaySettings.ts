import {
  formatScnLine,
  fxParam,
  fxToken,
  getSceneSchema,
  humanToScnToken,
  parseScene,
} from '@church-hub/mixer-osc'

import { settingField } from './settingField'
import { MixingInputError } from '../../console/mixingErrors'
import { resolveMixValue } from '../../console/resolveMixValue'
import type { ConsoleKind } from '../../types'
import type { Setting } from '../types'

/** An X Air effect parameter as its scene token, in the units of the effect the slot will run. */
function xairFxToken(
  scene: Map<string, string[]>,
  settings: Setting[],
  slot: string,
  par: number,
  value: string | number,
): string | undefined {
  const type =
    settings.find((x) => x.address === `/fx/${slot}/type`)?.value ??
    scene.get(`/fx/${slot}`)?.[0]
  const def = type === undefined ? undefined : fxParam(String(type), par)
  if (!def) return undefined
  if (typeof value === 'string' && def.choices?.includes(value)) return value
  return fxToken(def, Number(value))
}

/** The scene token a setting writes; undefined when the console can't take it (an address or a value it doesn't have). */
function settingToken(
  kind: ConsoleKind,
  scene: Map<string, string[]>,
  settings: Setting[],
  { address, value }: Setting,
): string | undefined {
  const fx =
    kind === 'xair' ? /^\/fx\/([1-4])\/par\/(\d\d)$/.exec(address) : null
  if (fx) return xairFxToken(scene, settings, fx[1] ?? '', Number(fx[2]), value)
  try {
    resolveMixValue(kind, {
      target: { kind: 'console' },
      param: address,
      value,
    })
  } catch (error) {
    if (error instanceof MixingInputError) return undefined
    throw error
  }
  const meta = getSceneSchema(kind === 'xair' ? 'xair' : 'x32').meta(address)
  return meta && humanToScnToken(value, meta)
}

/**
 * The scene's node lines with the settings written in, and the settings this
 * console can't take: those are reported and never sent.
 */
export function overlaySettings(
  lines: string[],
  settings: Setting[],
  kind: ConsoleKind,
): { lines: string[]; skipped: string[] } {
  const scene = parseScene(lines)
  const skipped: string[] = []
  const touched = new Set<string>()
  for (const setting of settings) {
    const field = settingField(setting.address, kind)
    const values = field ? scene.get(field.node) : undefined
    const token = values
      ? settingToken(kind, scene, settings, setting)
      : undefined
    if (!field || !values || token === undefined) {
      skipped.push(`${setting.address} = ${setting.value}`)
      continue
    }
    values[field.index] = token
    touched.add(field.node)
  }
  return {
    lines: [...touched].map((node) =>
      formatScnLine({ node, values: scene.get(node) ?? [] }),
    ),
    skipped,
  }
}
