import { CARD_ROUTING_BLOCKS, pad2 } from '@church-hub/mixer-osc'

import type { ListenWant, PlannedListen } from './types'
import { X32_MONITOR_L, X32_MONITOR_R } from './x32Monitor'
import {
  X32_OUTPUT_SETS,
  type X32OutputSet,
  x32OutputIndexes,
} from '../../hostfx/plan/x32OutputSets'
import { text } from '../../planText/planText'
import { blockChannels } from '../../routing/blockChannels'
import { blockOf } from '../../routing/blockOf'
import type { RoutingSnapshot } from '../../routing/types'
import { usbSendCarries } from '../../routing/usbSendCarries'
import { x32InputSet } from '../../routing/x32InputSet'
import { X32_TAP_OF } from '../taps/x32TapOf'
import type { TapPoint } from '../types'

const cardAddress = (block: string) => `/config/routing/CARD/${block}`
const POINT_OF = new Map<string, TapPoint>(
  Object.entries(X32_TAP_OF).map(([point, tap]) => [tap, point as TapPoint]),
)

interface Output {
  set: X32OutputSet
  index: number
  output: string
  source: number | undefined
  tap: string
}

/** The set that carries the console's solo bus beside its six aux outputs: channels 7-8 are Monitor L and R. */
const WITH_MONITOR = X32_OUTPUT_SETS.find(
  (set) => set.source === 'AUX1-6/Mon',
) as X32OutputSet

/** Monitor L/R as the card block carries them: no output of the console is set to them, nor needs to be. */
const MONITOR_OUTPUTS: Output[] = [X32_MONITOR_L, X32_MONITOR_R].map(
  (source, i) => ({
    set: WITH_MONITOR,
    index: 6 + i,
    output: `monitor/${i + 1}`,
    source,
    tap: '',
  }),
)

/**
 * Each want on an X32's USB: the outputs that already carry it are found (a speaker's own output, a P16 channel) and
 * only the card block is pointed at their set, a block nothing else on the computer uses (`kept`). No output is ever
 * changed: an output is what someone in the hall hears. So a source no output carries can't be had, and is said.
 */
export function planX32Listen(
  snapshot: RoutingSnapshot,
  wants: ListenWant[],
  kept: ReadonlySet<number>,
): PlannedListen {
  const now = { ...snapshot, values: { ...snapshot.values } }
  const held = new Set(kept)
  const plan: PlannedListen = { sends: [], changes: [], missing: [] }
  const inputs = x32InputSet(snapshot)

  const outputs: Output[] = X32_OUTPUT_SETS.flatMap((set) =>
    x32OutputIndexes(set).map((index) => {
      const output = `/outputs/${set.port}/${pad2(set.first + index)}`
      const source = snapshot.values[`${output}/src`]
      return {
        set,
        index,
        output,
        source:
          source === undefined || source === '' ? undefined : Number(source),
        tap: String(snapshot.values[`${output}/pos`] ?? ''),
      }
    }),
  ).concat(MONITOR_OUTPUTS)
  const carrying = (want: ListenWant): Output[] =>
    want.output !== undefined
      ? outputs.filter((o) => o.output === want.output)
      : want.taps.flatMap((tap) =>
          outputs.filter(
            (o) => o.source === want.source && sameTap(o.tap, tap),
          ),
        )

  const onCard = ({ set, index }: Output): number | undefined => {
    const block = CARD_ROUTING_BLOCKS.find(
      (b) => now.values[cardAddress(b)] === set.source,
    )
    return block && (blockChannels(block)[0] as number) + index
  }
  /** A block that can change: known (so it goes back), nothing on it kept, and not one whose returns the channels play. */
  const freeBlock = () =>
    [...CARD_ROUTING_BLOCKS]
      .reverse()
      .find(
        (b) =>
          snapshot.values[cardAddress(b)] !== undefined &&
          !blockChannels(b).some((usb) => held.has(usb)) &&
          !String(
            snapshot.values[`/config/routing/${inputs}/${b}`] ?? '',
          ).startsWith('CARD'),
      )
  const take = (
    want: ListenWant,
    usb: number,
    point: TapPoint,
    tap?: string,
  ) => {
    for (const other of blockChannels(blockOf(usb))) held.add(other)
    plan.sends.push({
      usb,
      label: want.label,
      ...(want.channel !== undefined && { channel: want.channel }),
      point,
      ...(tap && { tap }),
      want,
    })
  }

  for (const want of wants) {
    const candidates = carrying(want)
    const point = (o: Output): TapPoint =>
      want.channel === undefined
        ? 'mix'
        : (POINT_OF.get(o.tap.replace(/\+M$/, '')) ?? 'unknown')
    const ready = candidates.find((o) => onCard(o) !== undefined)
    if (ready) {
      take(want, onCard(ready) as number, point(ready), ready.tap)
      continue
    }
    const block = freeBlock()
    const output = candidates[0]
    if (output && block) {
      const address = cardAddress(block)
      plan.changes.push({
        address,
        value: output.set.source,
        from: snapshot.values[address] as string | number,
        purpose: text('purpose.cardCarries', {
          block,
          what: want.label,
        }),
      })
      now.values[address] = output.set.source
      take(want, onCard(output) as number, point(output), output.tap)
      continue
    }
    const socket =
      want.orSocket &&
      Array.from({ length: 32 }, (_, i) => i + 1).find((usb) =>
        usbSendCarries(now, usb).channels.includes(want.channel as number),
      )
    if (socket) {
      take(want, socket, 'socket')
      continue
    }
    plan.missing.push(
      output
        ? `${want.label}: every block of 8 USB sends is in use on this computer (a recording, the virtual mixer, a monitor, a mix OBS may take), so it can't be brought here now without changing what one of them gets.`
        : `${want.label}: no output of the console carries it${want.channel !== undefined ? ' at that point' : ''}, and a listen never changes an output, since someone may hear it.`,
    )
  }
  return plan
}

const sameTap = (a: string, b: string) =>
  a.replace(/\+M$/, '') === b.replace(/\+M$/, '')
