import { activeConsoleId } from './activeConsoleId'
import { problemText } from './problemText'
import { readConsoleRouting } from './readConsoleRouting'
import { returnTarget } from './returnTarget'
import { currentSession } from '../../console/consoleConnection'
import { readSlots } from '../store/readSlots'
import type { HostFxStatus, RoutingDiffer, SlotStatus } from '../types'

/**
 * Every Host FX slot saved for the chosen console and, when it is connected,
 * whether the console still has each one's routing: `ok`, or `lost` with the
 * values that differ (a scene load or a reboot): plan and apply it again.
 * `unknown` when the console isn't connected.
 */
export async function hostFxStatus(): Promise<HostFxStatus> {
  const consoleId = activeConsoleId()
  const saved = readSlots(consoleId)
  const connected = currentSession() !== null
  const addresses = [...new Set(saved.flatMap((s) => Object.keys(s.requires)))]
  const live =
    connected && saved.length
      ? (await readConsoleRouting(() => addresses)).values
      : null
  const slots: SlotStatus[] = saved.map((slot) => {
    const differs: RoutingDiffer[] = live
      ? Object.entries(slot.requires).flatMap(([address, wanted]) => {
          const now = live[address] ?? null
          return now !== null && String(now) === String(wanted)
            ? []
            : [{ address, wanted, now }]
        })
      : []
    return {
      slotId: slot.slotId,
      name: slot.name,
      label: slot.label,
      kind: slot.kind,
      returnsOn: returnTarget(slot),
      request: slot.request,
      engine: slot.engine,
      chain: slot.chain,
      groupId: slot.groupId,
      updatedAt: slot.updatedAt,
      state: !live ? 'unknown' : differs.length ? 'lost' : 'ok',
      differs,
      problems: differs.map((d) => problemText(slot, d)),
      pingLeft: slot.pingGroupId !== null,
    }
  })
  const used = (pick: (s: SlotStatus) => number[]) =>
    slots.flatMap((s) => pick(s).map((usb) => ({ usb, slotId: s.slotId })))
  return {
    consoleId,
    slots,
    usb: {
      inputs: used((s) => s.engine.inputs),
      outputs: used((s) => s.engine.outputs),
      passthrough: used((s) => s.engine.passthrough),
    },
  }
}
