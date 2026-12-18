import { channelsCarried } from './channelsCarried'
import { describeSendCarries } from './describeSendCarries'
import type { UsbSendPickRequest } from './pickUsbSend'
import type { ChannelNames, SendCarries } from './types'
import type { PickRank, UsbSendCandidate } from './usbSendCandidate'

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
  const text = describeSendCarries(carries, names)
  const candidate = (
    rank: PickRank,
    why: string[],
    loses: string[] = [],
  ): UsbSendCandidate => ({ usb, carries: text, rank, why, loses })
  if (request.wants?.(carries)) return candidate(1, ['already carries it'])
  const holder = request.claimed?.get(usb)
  if (holder) return candidate(4, [`held by ${holder}`])
  if (carries.kind === 'unknown')
    return candidate(4, ['the console did not say what it carries'])
  if (carries.kind === 'mix') {
    return candidate(4, [
      carries.label.startsWith('Main')
        ? 'the main mix, which a stream or recorder may use'
        : 'a mix',
    ])
  }
  if (carries.kind === 'aux-return' || carries.kind === 'aux-socket')
    return candidate(4, ['the aux in'])
  if (carries.kind === 'channel' && carries.usbReturn !== undefined)
    return candidate(4, [
      `Ch ${carries.channel} plays USB ${carries.usbReturn}`,
    ])
  const channels = channelsCarried(carries)
  const why: string[] = []
  const loses: string[] = []
  for (const channel of channels) {
    const name = names[channel]
    const links = (request.links ?? [])
      .filter((l) => l.channel === channel)
      .map((l) => l.why)
    if (!isDefaultName(name)) why.push(`Ch ${channel} is named '${name}'`)
    why.push(...links.map((l) => `Ch ${channel} is ${l}`))
    if (!isDefaultName(name) || links.length) {
      loses.push(
        `Ch ${channel}${name ? ` '${name}'` : ''}${links.length ? ` (${links.join('; ')})` : ''}`,
      )
    }
  }
  if (why.length) return candidate(4, why, loses)
  if (!request.levels && channels.length)
    return candidate(2, ['unnamed, not linked; its level was not read'])
  const levels = channels
    .map((c) => request.levels?.[c])
    .filter((db): db is number => db !== undefined)
  if (channels.length && levels.length < channels.length)
    return candidate(3, ['level not read'])
  if (levels.some((db) => db > SILENT_DB)) {
    return candidate(3, [
      `signal now (${Math.round(Math.max(...levels))} dBFS)`,
    ])
  }
  return candidate(2, channels.length ? ['unnamed, not linked, silent'] : [])
}
