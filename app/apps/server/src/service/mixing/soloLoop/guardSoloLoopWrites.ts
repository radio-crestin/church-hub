import { activeSoloLoop } from './activeSoloLoop'
import { soloLoopChannels } from './soloLoopChannels'
import { soloLoopChannelsHeard } from './soloLoopChannelsHeard'
import { soloLoopUsbSends } from './soloLoopUsbSends'
import { soloLoopWriteVerdict } from './soloLoopWriteVerdict'
import type { AddressWrite, SoloLoopVerdict } from './types'
import { connectedSession } from '../console/consoleConnection'
import { readRouting } from '../routing/readRouting'

const touchesUsbSends = (write: AddressWrite) =>
  write.address.startsWith('/routing/usb/') ||
  write.address.startsWith('/config/routing/CARD/')

/**
 * The solo-loop verdict on each write, in order: a parameter set, a playbook's step, a scene's values. Costs nothing
 * without a loop; the console's routing is read only when a write moves a USB send. Moving a send is refused only when
 * it leaves a loop channel on no send at all (a second send carrying the loop may go back where it was).
 */
export async function guardSoloLoopWrites(
  writes: AddressWrite[],
): Promise<SoloLoopVerdict[]> {
  const loop = activeSoloLoop()
  const channels = soloLoopChannels(loop)
  if (channels.length === 0) {
    return writes.map(() => ({ refusal: null, conflict: null, warning: null }))
  }
  const session = connectedSession()
  let loopSends: number[] = []
  if (writes.some(touchesUsbSends)) {
    const before = await readRouting(session)
    const after = {
      ...before,
      values: {
        ...before.values,
        ...Object.fromEntries(
          writes.map((w) => [w.address, w.value as string | number]),
        ),
      },
    }
    const heard = soloLoopChannelsHeard(after, loop)
    const deafens = soloLoopChannelsHeard(before, loop).some(
      (ch) => !heard.includes(ch),
    )
    loopSends = deafens ? soloLoopUsbSends(before, loop) : []
  }
  return writes.map((write) =>
    soloLoopWriteVerdict(write, channels, session.address.kind, loopSends),
  )
}
