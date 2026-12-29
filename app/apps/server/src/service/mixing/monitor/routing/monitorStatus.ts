import { soloMix } from './soloMix'
import { currentSession } from '../../console/consoleConnection'
import { mixerFamily } from '../../family/mixerFamily'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { activeSoloLoop } from '../../soloLoop/activeSoloLoop'
import { alreadyOnUsb } from '../plan/alreadyOnUsb'
import { BUS_COUNT } from '../plan/busCount'
import { busNameAddress } from '../plan/busNameAddress'
import { mixKeyOf } from '../plan/mixKeyOf'
import { mixLabel } from '../plan/mixLabel'
import { mixSources } from '../plan/mixSources'
import { readMonitorRoutings } from '../store/readMonitorRoutings'
import type {
  MixRef,
  MonitorMix,
  MonitorRoutingStatus,
  MonitorStatus,
} from '../types'

/**
 * Every monitor routing saved for the chosen console and, while it is
 * connected, whether the console still has each, every mix it has (named,
 * with where it is on USB now) and the solo loop as a mix. One read.
 */
export async function monitorStatus(): Promise<MonitorStatus> {
  const consoleId = activeConsoleId()
  const saved = readMonitorRoutings(consoleId)
  const session = currentSession()
  const kind = session ? mixerFamily(session.address.kind) : null
  const buses = kind
    ? Array.from({ length: BUS_COUNT[kind] }, (_, i) => i + 1)
    : []
  const snapshot = kind
    ? await readConsoleRouting((k) => [
        ...hostFxExtraAddresses(k),
        ...buses.map((bus) => busNameAddress(k, bus)),
        ...saved.flatMap((s) => Object.keys(s.requires)),
      ])
    : null
  const routings: MonitorRoutingStatus[] = saved.map((routing) => {
    const differs = snapshot
      ? Object.entries(routing.requires).flatMap(([address, wanted]) => {
          const now = snapshot.values[address] ?? null
          return now !== null && String(now) === String(wanted)
            ? []
            : [{ address, wanted, now }]
        })
      : []
    return {
      mixKey: routing.mixKey,
      mix: routing.mix,
      label: routing.label,
      usbChannels: routing.usbChannels,
      since: routing.createdAt,
      state: !snapshot ? 'unknown' : differs.length ? 'lost' : 'ok',
      differs,
      groupId: routing.groupId,
    }
  })
  if (!snapshot) return { consoleId, routings }
  const mixes: MonitorMix[] = [
    { kind: 'main' } as MixRef,
    ...buses.map((number): MixRef => ({ kind: 'bus', number })),
  ].map((mix) => {
    const name =
      mix.kind === 'bus'
        ? snapshot.values[busNameAddress(snapshot.kind, mix.number)]
        : undefined
    const mixKey = mixKeyOf(mix)
    return {
      mix,
      mixKey,
      label: mixLabel(mix, name ? String(name) : undefined),
      channels: snapshot.kind === 'wing' || mix.kind === 'main' ? 2 : 1,
      usbChannels:
        alreadyOnUsb(snapshot, mixSources(snapshot.kind, mix))?.usbChannels ??
        [],
      held: saved.some((s) => s.mixKey === mixKey),
    }
  })
  const solo = soloMix(snapshot, activeSoloLoop())
  return { consoleId, routings, mixes, ...(solo && { solo }) }
}
