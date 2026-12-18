import { activeSoloLoop } from './activeSoloLoop'
import { checkSoloLoop } from './checkSoloLoop'
import { soloLoopAddresses } from './soloLoopAddresses'
import { soloLoopChannels } from './soloLoopChannels'
import type { SoloLoopStatus } from './types'
import { connectedSession } from '../console/consoleConnection'
import { readConsoleValues } from '../console/readStripValues'

/** Whether the chosen console's solo loop is safe now, in one scene read of the loop channels. */
export async function readSoloLoopStatus(): Promise<SoloLoopStatus> {
  const loop = activeSoloLoop()
  const channels = soloLoopChannels(loop)
  if (channels.length === 0) return { channels, problems: [], safe: true }
  const session = connectedSession()
  const kind = session.address.kind
  const values = await readConsoleValues(
    session.driver,
    kind,
    soloLoopAddresses(kind, channels),
  )
  return checkSoloLoop((address) => values.get(address), kind, loop)
}
