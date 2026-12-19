import { monitorContext } from './monitorContext'
import { recordingWarnings } from './recordingWarnings'
import { soloLoopConflicts } from './soloLoopConflicts'
import { MixingInputError } from '../../console/mixingErrors'
import { conflictsWith } from '../../hostfx/plan/conflictsWith'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { PlanBuilder } from '../../hostfx/plan/PlanBuilder'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { usbText } from '../../planText/usbText'
import { recordingClaims } from '../../routing/recordingClaims'
import { busNameAddress } from '../plan/busNameAddress'
import { mixKeyOf } from '../plan/mixKeyOf'
import { planMonitorRouting } from '../plan/planMonitorRouting'
import { readMonitorRoutings } from '../store/readMonitorRoutings'
import type { MixRef, MonitorPlan } from '../types'

/** A monitor plays nothing back into the console: only what it requires can clash. */
const NO_ENGINE = { inputs: [], outputs: [], passthrough: [] }

/**
 * A mix's monitor routing planned on the connected console as it is now;
 * nothing is written. A mix already held is planned again from what it
 * needs: what the console lost (a scene load, a reboot) is set again.
 */
export async function planMonitor(
  mix: MixRef,
  usbSend?: number,
): Promise<MonitorPlan & { consoleId: string }> {
  const consoleId = activeConsoleId()
  const mixKey = mixKeyOf(mix)
  const saved = readMonitorRoutings(consoleId).find((r) => r.mixKey === mixKey)
  const snapshot = await readConsoleRouting((kind) => [
    ...hostFxExtraAddresses(kind),
    ...(mix.kind === 'bus' ? [busNameAddress(kind, mix.number)] : []),
    ...Object.keys(saved?.requires ?? {}),
  ])
  if (saved) {
    if (usbSend !== undefined && saved.usbChannels[0] !== usbSend) {
      throw new MixingInputError(
        `${saved.label} is monitored on USB ${saved.usbChannels.join('/')} already: release it first (monitor_routing_release).`,
        'monitorAlready',
      )
    }
    const plan = new PlanBuilder(snapshot)
    for (const [address, value] of Object.entries(saved.requires)) {
      plan.want(
        address,
        value,
        text('purpose.monitorSetAgain', {
          what: rawText(saved.label),
          usb: usbText(saved.usbChannels),
        }),
      )
    }
    return {
      consoleId,
      mix: saved.mix,
      mixKey,
      mixerKind: saved.mixerKind,
      label: saved.label,
      usbChannels: saved.usbChannels,
      changes: plan.changes,
      requires: saved.requires,
      notes: [],
      warnings: recordingWarnings(consoleId, snapshot, saved),
      conflicts: [
        // What the console lost is set again only where no recording holds it now.
        ...conflictsWith(
          Object.fromEntries(plan.changes.map((c) => [c.address, c.value])),
          NO_ENGINE,
          recordingClaims(consoleId, snapshot),
        ),
        ...(await soloLoopConflicts(plan.changes)),
      ],
      held: true,
    }
  }
  const busName =
    mix.kind === 'bus'
      ? snapshot.values[busNameAddress(snapshot.kind, mix.number)]
      : undefined
  const plan = planMonitorRouting(snapshot, mix, {
    usbSend,
    ...(busName && { busName: String(busName) }),
    context: monitorContext(consoleId, mixKey, snapshot),
  })
  return {
    ...plan,
    consoleId,
    warnings: [
      ...plan.warnings,
      ...recordingWarnings(consoleId, snapshot, plan),
    ],
    conflicts: [...plan.conflicts, ...(await soloLoopConflicts(plan.changes))],
  }
}
