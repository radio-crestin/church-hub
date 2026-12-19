import { occupiedChannels } from './occupiedChannels'
import { readChannelNow } from './readChannelNow'
import {
  isOn,
  numberOr,
  type SceneRead,
  sceneReader,
  textOf,
} from './sceneReader'
import type { ConsoleKind } from '../../types'
import { consoleModelOf, LIMITS } from '../planner/modelLimits'
import {
  busStrip,
  channelStrip,
  fxReturnStrips,
  insertSlotField,
  mainStrip,
  pad2,
  sendIndex,
} from '../planner/stripPaths'
import type {
  ChannelLink,
  ChannelNow,
  ConsoleModel,
  FxSlotNow,
  MixerNow,
  ReturnNow,
  UsbSendNow,
} from '../types'

/** Strips each FX slot is inserted on now ("ch 3", "bus 5"). */
function insertedSlots(
  read: SceneRead,
  model: ConsoleModel,
): Map<number, string[]> {
  const limits = LIMITS[model]
  const strips: Array<[string, string]> = [
    ...Array.from({ length: limits.channels }, (_, i): [string, string] => [
      channelStrip(i + 1),
      `ch ${i + 1}`,
    ]),
    ...Array.from({ length: limits.buses }, (_, i): [string, string] => [
      busStrip(model, i + 1),
      `bus ${i + 1}`,
    ]),
    [mainStrip(model), 'main'],
  ]
  const slots = new Map<number, string[]>()
  for (const [strip, label] of strips) {
    if (!isOn(read(`/${strip}/insert/on`))) continue
    const slot = Number(
      /^Fx(\d)/i.exec(textOf(read(`/${strip}/${insertSlotField(model)}`)))?.[1],
    )
    if (slot) slots.set(slot, [...(slots.get(slot) ?? []), label])
  }
  return slots
}

/** A channel's send to FX slot n is up (X Air its FX send, X32 the slot's FX bus). */
function sendsTo(
  read: SceneRead,
  model: ConsoleModel,
  channel: number,
  slot: number,
): boolean {
  const send = `/${channelStrip(channel)}/mix/${sendIndex(model, { fx: slot })}`
  if (model === 'x32' && !isOn(read(`${send}/on`))) return false
  return numberOr(read(`${send}/level`), -90) > -90
}

function fxSlotsNow(
  read: SceneRead,
  model: ConsoleModel,
  channels: ChannelNow[],
): FxSlotNow[] {
  const limits = LIMITS[model]
  const inserts = insertedSlots(read, model)
  const slots = [
    ...Array.from({ length: limits.sendFx }, (_, i) => i + 1),
    ...limits.insertFx,
  ]
  return slots.map((slot) => {
    const send = slot <= limits.sendFx
    const sendNode =
      model === 'x32'
        ? `/${busStrip(model, limits.fxBuses[slot - 1] ?? 0)}/config/name`
        : `/fxsend/${slot}/config/name`
    return {
      slot,
      type: textOf(read(`/fx/${slot}/type`)),
      sendName: send ? textOf(read(sendNode)) : '',
      returnName: send
        ? textOf(read(`/${fxReturnStrips(model, slot)[0]}/config/name`))
        : '',
      insertedOn: inserts.get(slot) ?? [],
      sentFrom: send
        ? channels
            .map((c) => c.channel)
            .filter((ch) => sendsTo(read, model, ch, slot))
        : [],
    }
  })
}

/** An X Air return strip: its name, the USB pair it plays, mute, fader and the sends that are up. */
function returnNow(read: SceneRead, strip: string): ReturnNow {
  const at = `/${strip}`
  // rtnsrc is the USB pair's index (U0102 = 0): the pair's first channel is index * 2 + 1.
  const pair = read(`${at}/config/rtnsrc`)
  const usb = /^U(\d\d)\d\d$/.exec(textOf(pair))?.[1]
  const sends = Array.from(
    { length: LIMITS.xair.buses + LIMITS.xair.sendFx },
    (_, i) => i + 1,
  ).filter((n) => numberOr(read(`${at}/mix/${pad2(n)}/level`), -90) > -90)
  return {
    strip,
    name: textOf(read(`${at}/config/name`)),
    ...(isOn(read(`${at}/preamp/rtnsw`)) && { usb: usb ? Number(usb) : 1 }),
    on: isOn(read(`${at}/mix/on`)),
    faderDb: numberOr(read(`${at}/mix/fader`), -90),
    sends,
  }
}

const SOCKET_TAPS = ['AIN', 'AIN+M']

/** The X Air USB sends that tap a channel strip (not its socket): they record whatever input a re-patch moves onto it. */
function usbSendsNow(read: SceneRead, channels: ChannelNow[]): UsbSendNow[] {
  return Array.from({ length: 18 }, (_, i) => i + 1).flatMap((usb) => {
    const src = read(`/routing/usb/${pad2(usb)}/src`)
    const pos = textOf(read(`/routing/usb/${pad2(usb)}/pos`))
    if (typeof src !== 'number' || src > 15 || SOCKET_TAPS.includes(pos))
      return []
    const channel = src + 1
    const name = channels.find((c) => c.channel === channel)?.name
    return [
      {
        usb,
        channel,
        carries: `Ch ${channel}${name ? ` "${name}"` : ''} (${pos})`,
      },
    ]
  })
}

/** The console before the setup, from its scene, with the channels the stage links to. */
export function readMixerNow(
  lines: string[],
  kind: ConsoleKind,
  links: ChannelLink[],
): MixerNow {
  const model = consoleModelOf(kind)
  const read = sceneReader(lines, kind)
  const limits = LIMITS[model]
  const channels = Array.from({ length: limits.channels }, (_, i) =>
    readChannelNow(read, kind, model, i + 1),
  )
  return {
    channels,
    occupied: occupiedChannels(read, model, channels, links),
    buses: Array.from({ length: limits.buses }, (_, i) => ({
      bus: i + 1,
      name: textOf(read(`/${busStrip(model, i + 1)}/config/name`)),
      compOn: isOn(read(`/${busStrip(model, i + 1)}/dyn/on`)),
    })),
    dcas: Array.from({ length: limits.dcas }, (_, i) => ({
      number: i + 1,
      name: textOf(read(`/dca/${i + 1}/config/name`)),
    })),
    fx: fxSlotsNow(read, model, channels),
    links,
    ...(model === 'xair' && {
      returns: ['aux', '1', '2', '3', '4'].map((n) =>
        returnNow(read, `rtn/${n}`),
      ),
      usbSends: usbSendsNow(read, channels),
    }),
  }
}
