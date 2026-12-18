import {
  describeAddress,
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
} from '@church-hub/mixer-osc'

import { displayValue } from './displayValue'
import { tokenIn } from './tokenIn'
import type { SceneFamily } from './types'
import { stripAddresses, stripDefs } from '../../console/consoleLayout'
import type { ConsoleValues } from '../../console/readStripValues'
import { toMixStrip } from '../../console/toMixStrip'

/** The scene in a few lines: each named strip (and the main) with its mute, fader, pan and the processing that is on. */
export function stateOverview(lines: string[], family: SceneFamily): string[] {
  const schema = getSceneSchema(family)
  const scene = parseScene(lines)
  const token = (address: string) => tokenIn(scene, address, schema)
  const shown = (address: string) =>
    displayValue(token(address), address, schema)
  const isOn = (address: string) => token(address)?.toUpperCase() === 'ON'
  return stripDefs(family).flatMap((def) => {
    const values: ConsoleValues = new Map()
    for (const address of Object.values(stripAddresses(def))) {
      const meta = schema.meta(address)
      const at = token(address)
      if (meta && at !== null) values.set(address, scnTokenToHuman(at, meta))
    }
    const strip = toMixStrip(def, values)
    if (!strip.name && strip.kind !== 'main') return []
    const base = `/${def.id}`
    const parts = [strip.on ? 'on' : 'muted']
    parts.push(`fader ${strip.level <= -90 ? '-∞' : strip.level} dB`)
    if (strip.pan !== null && strip.pan !== 0) parts.push(`pan ${strip.pan}`)
    if (isOn(`${base}/preamp/hpon`)) {
      parts.push(`low cut ${shown(`${base}/preamp/hpf`)}`)
    }
    if (isOn(`${base}/gate/on`)) parts.push(`gate ${shown(`${base}/gate/thr`)}`)
    if (isOn(`${base}/dyn/on`)) {
      parts.push(
        `comp ${shown(`${base}/dyn/thr`)} ${shown(`${base}/dyn/ratio`)}:1`,
      )
    }
    if (isOn(`${base}/eq/on`)) parts.push('EQ')
    const label = describeAddress(`${base}/config/name`, schema).stripLabel
    return [
      `${label}${strip.name ? ` (${strip.name})` : ''}: ${parts.join(', ')}`,
    ]
  })
}
