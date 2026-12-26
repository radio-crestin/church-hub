import { activeSoloLoop } from './activeSoloLoop'
import { readSoloLoopStatus } from './readSoloLoopStatus'
import { soloLoopUsbSends } from './soloLoopUsbSends'
import type { SoloLoop, SoloLoopStatus } from './types'
import { connectedSession } from '../console/consoleConnection'
import { readRouting } from '../routing/readRouting'

export interface SoloLoopReport extends SoloLoopStatus {
  loop: SoloLoop | null
  /** The USB sends (X32: card outputs) carrying the loop to the computer: what Listen records. */
  usbSends: number[]
}

/** The chosen console's solo loop, whether it is safe, and where the computer hears it. Settings › Mixing › Devices. */
export async function soloLoopReport(): Promise<SoloLoopReport> {
  const loop = activeSoloLoop() ?? null
  const status = await readSoloLoopStatus()
  if (!loop) return { ...status, loop, usbSends: [] }
  const routing = await readRouting(connectedSession())
  return { ...status, loop, usbSends: soloLoopUsbSends(routing, loop) }
}
