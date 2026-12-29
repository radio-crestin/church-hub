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

/**
 * Reads every strip's desk values (name, colour, mute, fader, pan, DCAs) in
 * one read of their nodes: a strip without values isn't on this console.
 * `isWhole`: the network never dropped meanwhile. Throws when the console stopped
 * answering.
 */
export async function readStripValues(
  driver: ConsoleDriver,
  kind: ConsoleKind,
): Promise<{ values: ConsoleValues; isWhole: boolean }> {
  const located = locate(
    kind,
    stripDefs(kind).flatMap((strip) => Object.values(stripAddresses(strip))),
  )
  const { lines, isWhole } = await driver.readNodes(nodesOf(located))
  return { values: valuesIn(lines, located), isWhole }
}

/** Reads these parameters in one scene read of the nodes that hold them; the ones the console has no node for are left out. */
export async function readConsoleValues(
  driver: ConsoleDriver,
  kind: ConsoleKind,
  addresses: string[],
): Promise<ConsoleValues> {
  const located = locate(kind, addresses)
  return valuesIn(await driver.getSnapshotScnNodes(nodesOf(located)), located)
}

/** Where a console keeps these parameters, but for the ones it has no node for. */
function locate(kind: ConsoleKind, addresses: string[]) {
  const schema = getSceneSchema(mixerFamily(kind))
  return addresses.flatMap((address) => {
    const at = schema.locate(address)
    const meta = schema.meta(address)
    return at && meta ? [{ address, meta, ...at }] : []
  })
}

const nodesOf = (located: ReturnType<typeof locate>) => [
  ...new Set(located.map((field) => field.node)),
]

function valuesIn(
  lines: string[],
  located: ReturnType<typeof locate>,
): ConsoleValues {
  const scene = parseScene(lines)
  const values: ConsoleValues = new Map()
  for (const { address, meta, node, index } of located) {
    const token = scene.get(node)?.[index]
    // A field of a model its block doesn't hold now has no value.
    if (token === undefined || token === ABSENT_TOKEN) continue
    values.set(address, valueOfToken(address, token, meta))
  }
  return values
}
