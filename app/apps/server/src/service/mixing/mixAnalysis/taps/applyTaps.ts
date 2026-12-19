import { LISTENING_OWNER } from './listeningOwner'
import { planX32Taps } from './planX32Taps'
import { restoreTapsInTurn } from './restoreTapsInTurn'
import { tapClaims } from './tapClaims'
import { x32TapAddresses } from './x32TapAddresses'
import { X32_TAP_OF } from './x32TapOf'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { MixingConflictError } from '../../console/mixingErrors'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { mixingLogger } from '../../logger'
import { soloLoopConflicts } from '../../monitor/routing/soloLoopConflicts'
import { englishText } from '../../planText/englishText'
import type { PlanText } from '../../planText/planText'
import { currentConsole } from '../../recordings/currentConsole'
import { channelNamesNow } from '../../recordings/recorder/channelNamesNow'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { claimRouting } from '../../routing/claimRouting'
import type { MixWriter } from '../../tools/types'
import { channelLabel } from '../channelLabel'
import type { TapAt, UsbSend } from '../types'

export interface AppliedTaps {
  /** The USB sends carrying the channels at the tap, in the order asked. */
  sends: UsbSend[]
  /** What someone in the room could hear change (a borrowed output, an output's tap moved). */
  warnings: PlanText[]
}

/**
 * Takes the console's routing for a capture at a tap point (claimRouting: refused while a recording, the playback,
 * a measurement or a ring-out holds it) and sets it as one change-log group, saving what it overwrote in the
 * capture's restore point first, so restoreTaps (or usb_routing_restore after a crash) puts it back. Planned and
 * applied in the console's routing turn, then its console turn, like a monitor: Host FX, monitors and the solo loop
 * are checked as they are then. On any failure what was written goes back and the routing is freed.
 */
export function applyTaps(
  consoleId: string,
  channels: number[],
  at: TapAt,
  writer: MixWriter,
): Promise<AppliedTaps> {
  return inRoutingTurn(consoleId, () =>
    inConsoleTurn(() => applyInTurn(consoleId, channels, at, writer)),
  )
}

async function applyInTurn(
  consoleId: string,
  channels: number[],
  at: TapAt,
  writer: MixWriter,
): Promise<AppliedTaps> {
  const { key } = currentConsole()
  const names = channelNamesNow()
  const label = `Capture of ${channels.map((c) => channelLabel(c, names)).join(', ')} at ${at}`
  claimRouting(key, { ...LISTENING_OWNER, name: label })
  try {
    const snapshot = await readConsoleRouting((kind) => [
      ...hostFxExtraAddresses(kind),
      ...x32TapAddresses(),
    ])
    const plan = planX32Taps(
      snapshot,
      channels,
      at,
      tapClaims(consoleId, snapshot),
    )
    const refused = [
      ...plan.conflicts,
      ...(await soloLoopConflicts(plan.changes)),
    ]
    if (refused.length) {
      throw new MixingConflictError(
        `Not captured: listening at ${at} would break other routing. ${refused.map(englishText).join(' ')}`,
        refused[0],
      )
    }
    await applyRoutingWithRestore({
      label,
      owner: LISTENING_OWNER,
      changes: plan.changes.map(({ address, value, from, purpose }) => ({
        address,
        value,
        from: from ?? undefined,
        purpose,
      })),
      writer,
    })
    return {
      sends: channels.map((channel, i) => ({
        usb: plan.usbChannels[i] as number,
        label: channelLabel(channel, names),
        channel,
        point: at,
        tap: X32_TAP_OF[at],
      })),
      warnings: plan.warnings,
    }
  } catch (error) {
    await restoreTapsInTurn(writer).catch((restoreError: unknown) =>
      mixingLogger.error('Putting back a capture routing failed', {
        error: String(restoreError),
      }),
    )
    throw error
  }
}
