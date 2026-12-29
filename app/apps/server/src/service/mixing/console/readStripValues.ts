import {
  ABSENT_TOKEN,
  type ConsoleDriver,
  getSceneSchema,
  parseScene,
} from '@church-hub/mixer-osc'

import { stripAddresses, stripDefs } from './consoleLayout'
import { valueOfToken } from './valueOfToken'
import { mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

export type ConsoleValues = Map<string, string | number>

/** Reads every strip's desk values (name, colour, mute, fader, pan, DCAs) in one scene read of their nodes. */
export function readStripValues(
  driver: ConsoleDriver,
  kind: ConsoleKind,
): Promise<ConsoleValues> {
  const addresses = stripDefs(kind).flatMap((strip) =>
    Object.values(stripAddresses(strip)),
  )
  return readConsoleValues(driver, kind, addresses)
}

/** Reads these parameters in one scene read of the nodes that hold them; the ones the console has no node for are left out. */
export async function readConsoleValues(
  driver: ConsoleDriver,
  kind: ConsoleKind,
  addresses: string[],
): Promise<ConsoleValues> {
  const schema = getSceneSchema(mixerFamily(kind))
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
    // A field of a model its block doesn't hold now has no value.
    if (token === undefined || token === ABSENT_TOKEN) continue
    values.set(address, valueOfToken(address, token, meta))
  }
  return values
}
