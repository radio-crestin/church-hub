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
}

/** Reads every node of the connected console; throws MixingNotConnectedError when none answers. */
export async function readConsoleScene(): Promise<ConsoleScene> {
  const session = connectedSession()
  const lines = await session.driver.getSnapshotScn()
  const saved = getSavedConsole()
  return {
    lines,
    family: sceneFamily(session.address.kind),
    consoleId:
      saved?.id && sameAddress(saved, session.address) ? saved.id : null,
  }
}
