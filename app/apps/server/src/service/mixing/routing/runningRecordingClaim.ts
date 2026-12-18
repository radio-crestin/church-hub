import { routingHolders } from './routingHolders'
import type { RoutingSnapshot } from './types'
import { x32RecordedAddresses } from './x32RecordedAddresses'
import { xairAddress } from './xairAddresses'
import type { SlotClaim } from '../hostfx/types'
import { text } from '../planText/planText'
import { rawText } from '../planText/rawText'
import { listRecordings } from '../recordings/listRecordings'

/**
 * A recording running on the console, as the claim on what it records: its USB sends (on an X32, their card blocks
 * and the outputs patched to them) as they are now (`snapshot`), from the moment they are planned (claimSends);
 * null when none runs.
 */
export function runningRecordingClaim(
  consoleId: string,
  snapshot: RoutingSnapshot,
): SlotClaim | null {
  const running = routingHolders.get(consoleId)
  if (running?.kind !== 'recording') return null
  const sends =
    running.sends ??
    (listRecordings(running.id)[0]?.tracks ?? []).map((t) => t.index)
  const addresses =
    snapshot.kind === 'xair'
      ? sends.flatMap((usb) => [
          xairAddress.sendSource(usb),
          xairAddress.sendTap(usb),
        ])
      : x32RecordedAddresses(sends, snapshot)
  return {
    slotId: `recording:${running.id}:sends`,
    name: running.name,
    holder: text('label.recordingHolder', { name: rawText(running.name) }),
    requires: Object.fromEntries(
      addresses.flatMap((address) => {
        const value = snapshot.values[address]
        return value === undefined ? [] : [[address, value]]
      }),
    ),
    engine: { inputs: sends, outputs: [], passthrough: [] },
  }
}
