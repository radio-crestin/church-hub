import { getSceneSchema, parseScene } from '@church-hub/mixer-osc'

import type { SceneFamily } from './types'
import { nextTurn } from '../../../utils/nextTurn'
import { connectedSession } from '../console/consoleConnection'
import { seedValues } from '../console/seedValues'
import { sameAddress } from '../consoles/sameAddress'
import { mixerFamily } from '../family/mixerFamily'
import { mixingLogger } from '../logger'
import { getSavedConsole } from '../savedConsole'

export interface ConsoleScene {
  lines: string[]
  family: SceneFamily
  /** The saved console it is (Settings › Mixing › Devices), when it is one. */
  consoleId: string | null
  /** Nodes the console never answered for, even asked again: unknown, not part of this read. */
  missing: string[]
}

/** The scene's nodes the read has no line for. */
function missingNodes(lines: string[], family: SceneFamily): string[] {
  const read = parseScene(lines)
  return getSceneSchema(family).nodePaths.filter((node) => !read.has(node))
}

/**
 * Reads every node of the connected console, asks once more for those that
 * didn't answer (a busy network), and says which still never did; the
 * session learns the values it didn't know (seedValues). Throws
 * MixingNotConnectedError when none answers.
 */
export async function readConsoleScene(): Promise<ConsoleScene> {
  const session = connectedSession()
  const family = mixerFamily(session.address.kind)
  let lines = await session.driver.getSnapshotScn()
  // A whole scene is thousands of lines: each pass over them in a turn of its own.
  await nextTurn()
  let missing = missingNodes(lines, family)
  if (missing.length > 0 && session.driver.getSnapshotScnNodes) {
    lines = [...lines, ...(await session.driver.getSnapshotScnNodes(missing))]
    missing = missingNodes(lines, family)
  }
  if (missing.length > 0) {
    mixingLogger.warn('The console did not answer for part of its scene', {
      missing: missing.length,
      first: missing.slice(0, 5),
    })
  }
  await nextTurn()
  seedValues(session, lines, family)
  await nextTurn()
  const saved = getSavedConsole()
  return {
    lines,
    family,
    missing,
    consoleId:
      saved?.id && sameAddress(saved, session.address) ? saved.id : null,
  }
}
