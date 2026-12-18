import type { XairPatch } from '@church-hub/mixer-osc'

import { compactList } from './compactList'
import { channelsCarried } from './channelsCarried'
import { describeSendCarries } from './describeSendCarries'
import type { ChannelNames, SendCarries } from './sendCarries'
import { xairNamesOf } from './xairNamesOf'
import { xairPatchOf } from './xairPatchOf'
import { xairSendOf } from './xairSendOf'
import { MixingInputError } from '../../console/mixingErrors'
import type {
  ChannelLink,
  PickRank,
  RoutingSnapshot,
  UsbSendCandidate,
} from '../types'

const XAIR_USB_SENDS = 18

/** An input meter at or below this is silent. */
const SILENT_DB = -60

export interface UsbSendPickRequest {
  /** What the new use puts on the send: true when `carries` is it already (rank 1). */
  wants?: (carries: SendCarries) => boolean
  /** The caller named the send: it is used even when in use, with a warning. */
  usbSend?: number
  links?: ChannelLink[]
  /** Input meter levels now (dBFS) by channel. */
  levels?: Record<number, number>
  /** Sends other slots hold: never picked, refused when named. */
  claimed?: ReadonlyMap<number, string>
  /** "the slot": for the warnings. */
  use: string
}

export interface UsbSendPick {
  /** The chosen send; absent when the caller must ask (needsChoice). */
  usb?: number
  notes: string[]
  warnings: string[]
  needsChoice?: UsbSendCandidate[]
}

const isDefaultName = (name: string | undefined) =>
  !name || /^(ch|channel)\s*0?\d{1,2}$/i.test(name.trim())

/** The patch to rank by: a channel whose insrc wasn't reported is taken to be on its factory socket. */
function pickerPatch(snapshot: RoutingSnapshot): {
  patch: XairPatch
  guessed: number[]
} {
  const patch = new Map(xairPatchOf(snapshot))
  const guessed = [...patch]
    .filter(([, index]) => index === undefined)
    .map(([channel]) => channel)
  for (const channel of guessed) patch.set(channel, channel - 1)
  return { patch, guessed }
}

function rankOne(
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
    return candidate(4, [`Ch ${carries.channel} plays USB ${carries.usbReturn}`])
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
    return candidate(3, [`signal now (${Math.round(Math.max(...levels))} dBFS)`])
  }
  return candidate(2, channels.length ? ['unnamed, not linked, silent'] : [])
}

/**
 * Picks the X Air USB send for a new use: one that already carries it, else
 * an unnamed, unlinked, silent one, else one with a signal (said so), highest
 * number first (the factory routing puts the channels from USB 1 up). Never
 * one holding a named or linked channel or a mix unless `usbSend` names it;
 * when none is free, the candidates for the person to choose from.
 */
export function pickXairUsbSend(
  snapshot: RoutingSnapshot,
  request: UsbSendPickRequest,
): UsbSendPick {
  const { patch, guessed } = pickerPatch(snapshot)
  const names = xairNamesOf(snapshot)
  const ranked = Array.from({ length: XAIR_USB_SENDS }, (_, i) =>
    rankOne(i + 1, xairSendOf(snapshot, i + 1, patch), names, request),
  )
  const notes: string[] = []
  const warnings: string[] = []
  if (guessed.length) {
    warnings.push(
      `The console did not report the input patch of Ch ${compactList(guessed)}: taken to be on the factory socket (In N → Ch N) to tell which USB sends are in use.`,
    )
  }

  if (request.usbSend !== undefined) {
    const c = ranked[request.usbSend - 1]
    if (!c) throw new MixingInputError(`X Air USB sends are 1-${XAIR_USB_SENDS}.`)
    if (request.claimed?.has(c.usb) && c.rank !== 1) {
      throw new MixingInputError(
        `USB ${c.usb} is held by ${request.claimed.get(c.usb)}: pick another USB send.`,
      )
    }
    if (c.loses.length) {
      warnings.push(
        `USB ${c.usb} carried ${c.carries}${c.why.length ? ` (${c.why.join('; ')})` : ''}: a multitrack recording loses that track while ${request.use} is on. Removing it puts it back.`,
      )
    } else if (c.rank === 4) {
      warnings.push(
        `USB ${c.usb} carried ${c.carries} (${c.why.join('; ')}): it carries ${request.use}'s audio instead while it is on.`,
      )
    } else if (c.rank === 3) {
      notes.push(`USB ${c.usb} carried ${c.carries} (${c.why.join('; ')}).`)
    }
    return { usb: c.usb, notes, warnings }
  }

  const best = [...ranked]
    .reverse()
    .filter((c) => c.rank <= 3)
    .sort((a, b) => a.rank - b.rank)[0]
  if (!best) {
    return {
      notes,
      warnings,
      needsChoice: ranked.filter((c) => !request.claimed?.has(c.usb)),
    }
  }
  if (best.rank === 3) {
    warnings.push(
      `USB ${best.usb} carried ${best.carries} (${best.why.join('; ')}): no free silent send was left. A multitrack recording loses that track while ${request.use} is on.`,
    )
  } else if (best.rank === 2) {
    notes.push(
      `USB ${best.usb} carried ${best.carries}${best.why.length ? ` (${best.why.join('; ')})` : ''}.`,
    )
  }
  return { usb: best.usb, notes, warnings }
}
