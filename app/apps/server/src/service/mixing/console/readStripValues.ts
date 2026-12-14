import {
  getSceneSchema,
  parseScene,
  scnTokenToHuman,
  type X32Driver,
} from '@church-hub/mixer-osc'

import { stripAddresses, stripDefs } from './consoleLayout'
import type { ConsoleKind } from '../types'

export type ConsoleValues = Map<string, string | number>

/** Reads every strip's name, colour, mute and fader in one scene read of their config and mix nodes. */
export async function readStripValues(
  driver: X32Driver,
  kind: ConsoleKind,
): Promise<ConsoleValues> {
  const schema = getSceneSchema(kind === 'xair' ? 'xair' : 'x32')
  const addresses = stripDefs(kind).flatMap((strip) =>
    Object.values(stripAddresses(strip.id)),
  )
  const located = addresses.flatMap((address) => {
    const at = schema.locate(address)
    const meta = schema.meta(address)
    return at && meta ? [{ address, meta, ...at }] : []
  })
  const nodes = [...new Set(located.map((field) => field.node))]
  const scene = parseScene(await driver.getSnapshotScnNodes(nodes))
  const values: ConsoleValues = new Map()
  for (const { address, meta, node, index } of located) {
    const token = scene.get(node)?.[index]
    if (token !== undefined) values.set(address, scnTokenToHuman(token, meta))
  }
  return values
}
