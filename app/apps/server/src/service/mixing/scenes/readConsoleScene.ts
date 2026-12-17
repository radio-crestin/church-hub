import { getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import { sceneFamily } from './sceneFamily'
import type { SceneFamily } from './types'
import { connectedSession } from '../console/consoleConnection'
import { sameAddress } from '../consoles/sameAddress'
import { getSavedConsole } from '../savedConsole'

export interface ConsoleScene {
  lines: string[]
  family: SceneFamily
  /** The saved console it is (Setup › Consoles), when it is one. */
  consoleId: string | null
  /** Nodes the console never answered for (a busy network): a part read, not a whole scene. */
  missing: number
}

/**
 * Reads every node of the connected console, saying how many never
 * answered; throws MixingNotConnectedError when none answers.
 */
export async function readConsoleScene(): Promise<ConsoleScene> {
  const session = connectedSession()
  const lines = await session.driver.getSnapshotScn()
  const family = sceneFamily(session.address.kind)
  const schema = getSceneSchema(family)
  const read = [...parseScene(lines).keys()].filter((node) =>
    schema.hasNode(node),
  ).length
  const saved = getSavedConsole()
  return {
    lines,
    family,
    missing: Math.max(schema.nodeCount - read, 0),
    consoleId:
      saved?.id && sameAddress(saved, session.address) ? saved.id : null,
  }
}
