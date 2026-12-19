import { channelsCarried } from './channelsCarried'
import { describeSendCarries } from './describeSendCarries'
import type { UsbSendPickRequest } from './pickUsbSend'
import type { ChannelNames, SendCarries } from './types'
import type { PickRank, UsbSendCandidate } from './usbSendCandidate'
import { namedText } from '../planText/namedText'
import { type PlanText, text } from '../planText/planText'

/** An input meter at or below this is silent. */
const SILENT_DB = -60

const isDefaultName = (name: string | undefined) =>
  !name || /^(ch|channel)\s*0?\d{1,2}$/i.test(name.trim())

/** How free one X Air USB send is for the new use, and why. */
export function pickUsbSendRank(
  usb: number,
  carries: SendCarries,
  names: ChannelNames,
  request: UsbSendPickRequest,
): UsbSendCandidate {
  const said = describeSendCarries(carries, names)
  const candidate = (
    rank: PickRank,
    why: PlanText[],
    loses: PlanText[] = [],
  ): UsbSendCandidate => ({ usb, carries: said, rank, why, loses })
  if (request.wants?.(carries))
    return candidate(1, [text('why.alreadyCarries')])
  const holder = request.claimed?.get(usb)
  if (holder) return candidate(4, [text('why.heldBy', { holder })])
  if (carries.kind === 'unknown') return candidate(4, [text('why.unknown')])
  if (carries.kind === 'mix') {
    return candidate(4, [
      text(carries.label.startsWith('Main') ? 'why.mainMix' : 'why.mix'),
    ])
  }
  if (carries.kind === 'aux-return' || carries.kind === 'aux-socket')
    return candidate(4, [text('why.auxIn')])
  if (carries.kind === 'channel' && carries.usbReturn !== undefined)
    return candidate(4, [
      text('why.playsUsb', {
        channel: carries.channel,
        usb: carries.usbReturn,
      }),
    ])
  const channels = channelsCarried(carries)
  const why: PlanText[] = []
  const loses: PlanText[] = []
  for (const channel of channels) {
    const name = names[channel]
    const links = (request.links ?? [])
      .filter((l) => l.channel === channel)
      .map((l) => l.why)
    if (!isDefaultName(name))
      why.push(text('why.named', { channel, name: name as string }))
    why.push(...links.map((link) => text('why.linked', { channel, link })))
    if (!isDefaultName(name) || links.length) {
      const strip = namedText(text('label.ch', { n: channel }), name)
      loses.push(links.length ? text('label.linked', { strip, links }) : strip)
    }
  }
  if (why.length) return candidate(4, why, loses)
  if (!request.levels && channels.length)
    return candidate(2, [text('why.freeLevelUnread')])
  const levels = channels
    .map((c) => request.levels?.[c])
    .filter((db): db is number => db !== undefined)
  if (channels.length && levels.length < channels.length)
    return candidate(3, [text('why.levelUnread')])
  if (levels.some((db) => db > SILENT_DB)) {
    return candidate(3, [
      text('why.signal', { db: Math.round(Math.max(...levels)) }),
    ])
  }
  return candidate(2, channels.length ? [text('why.free')] : [])
}
