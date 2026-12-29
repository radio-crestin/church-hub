import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingSnapshot } from '../../../routing/types'
import { soloLoopChannels } from '../../../soloLoop/soloLoopChannels'
import { soloLoopUsbSends } from '../../../soloLoop/soloLoopUsbSends'
import { type SoloLoop } from '../../../soloLoop/types'
import type { UsbSend } from '../../types'
import { planListen } from '../planListen'
import { planX32Listen } from '../planX32Listen'
import type { ListenWant, PlannedListen } from '../types'
import { X32_MONITOR_L, X32_MONITOR_R } from '../x32Monitor'

/** How the console's solo bus reaches this computer: `card`, an X32's own Monitor L/R; `loop`, the phones cabled back. */
export type SoloWay = 'card' | 'loop'

export interface SoloRoute {
  /** Null when it can't be heard here now: `plan.missing` says why. */
  way: SoloWay | null
  /** Left, then right (one for a mono loop). */
  plan: PlannedListen
}

export interface SoloRouteContext {
  sends: UsbSend[]
  kept: ReadonlySet<number>
  names: Record<string, string>
  loop: SoloLoop | undefined
}

const SIDES = ['left', 'right'] as const

/**
 * How to get the solo bus on USB as the console stands. An X32 has it on the card beside its aux outputs ("AUX1-6/Mon"),
 * so a free card block is enough and no cable is; an X Air sends no solo over USB, nor is a WING known to, so it takes the solo loop, on the
 * sends that carry it already, else on a free one.
 */
export function soloRoute(
  snapshot: RoutingSnapshot,
  { sends, kept, names, loop }: SoloRouteContext,
): SoloRoute {
  const missing: string[] = []
  if (snapshot.kind === 'x32') {
    const plan = planX32Listen(
      snapshot,
      [X32_MONITOR_L, X32_MONITOR_R].map(
        (source, i): ListenWant => ({
          label: `the solo bus, ${SIDES[i]}`,
          source,
          taps: ['', 'POST', 'PRE', 'IN/LC'],
        }),
      ),
      kept,
    )
    if (plan.missing.length === 0) return { way: 'card', plan }
    missing.push(
      'Every block of 8 USB sends is in use on this computer (a recording, the virtual mixer, a monitor, a mix OBS may take), so the solo bus can’t be brought here now.',
    )
  }
  const channels = soloLoopChannels(loop)
  if (channels.length === 0) {
    if (snapshot.kind !== 'x32')
      missing.push(
        'This mixer sends no solo over USB, and no solo loop is set (its phones output cabled into one or two inputs). When that cable is there, solo_loop_find finds its inputs.',
      )
    return { way: null, plan: { sends: [], changes: [], missing } }
  }
  const carried = soloLoopUsbSends(snapshot, loop)
    .filter((usb) => !silentWhileMuted(snapshot, usb))
    .slice(0, 2)
  if (carried.length >= channels.length || snapshot.kind === 'x32') {
    if (carried.length === 0) {
      missing.push(
        `No USB send carries the solo loop (Ch ${channels.join(', ')}).`,
      )
      return { way: null, plan: { sends: [], changes: [], missing } }
    }
    return {
      way: 'loop',
      plan: {
        sends: carried.map((usb, i) => {
          const label = `the solo bus, ${SIDES[i]}`
          return {
            usb,
            label,
            point: 'socket',
            want: { label, source: 0, taps: [] },
          }
        }),
        changes: [],
        missing: [],
      },
    }
  }
  const plan = planListen(snapshot, {
    sends,
    wants: channels.map(
      (channel, i): ListenWant => ({
        label: `the solo bus, ${SIDES[i]}`,
        channel,
        source: channel - 1,
        taps: [snapshot.kind === 'wing' ? 'SOCKET' : 'AIN'],
      }),
    ),
    kept,
    names,
  })
  return plan.sends.length > 0
    ? { way: 'loop', plan }
    : { way: null, plan: { ...plan, missing: [...missing, ...plan.missing] } }
}

/** The loop's channels stay muted: an X Air tap with "+M" is silent then. */
const silentWhileMuted = (snapshot: RoutingSnapshot, usb: number) =>
  String(snapshot.values[`/routing/usb/${pad2(usb)}/pos`] ?? '').endsWith('+M')
