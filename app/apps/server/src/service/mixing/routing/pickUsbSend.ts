import { carriedText } from './carriedText'
import type { ChannelLink } from './channelLink'
import { compactList } from './compactList'
import { pickUsbSendPatch } from './pickUsbSendPatch'
import { pickUsbSendRank } from './pickUsbSendRank'
import type { RoutingSnapshot, SendCarries } from './types'
import type { UsbSendCandidate } from './usbSendCandidate'
import { xairNamesOf } from './xairNamesOf'
import { xairSendOf } from './xairSendOf'
import { MixingInputError } from '../console/mixingErrors'
import { type PlanText, text } from '../planText/planText'

const XAIR_USB_SENDS = 18

export interface UsbSendPickRequest {
  /** What the new use puts on the send: true when `carries` is it already (rank 1). */
  wants?: (carries: SendCarries) => boolean
  /** The caller named the send: it is used even when in use, with a warning. */
  usbSend?: number
  links?: ChannelLink[]
  /** Input meter levels now (dBFS) by channel. */
  levels?: Record<number, number>
  /** Sends something else holds (a Host FX slot, a monitor), with who in words: never picked, refused when named. */
  claimed?: ReadonlyMap<number, PlanText>
  /** "the slot": for the warnings. */
  use: PlanText
}

export interface UsbSendPick {
  /** The chosen send; absent when the caller must ask (needsChoice). */
  usb?: number
  notes: PlanText[]
  warnings: PlanText[]
  needsChoice?: UsbSendCandidate[]
}

/**
 * Picks the X Air USB send for a new use (a Host FX slot, a recording): one
 * that already carries it, else an unnamed, unlinked, silent one, else one
 * with a signal (said so), highest number first (the factory routing puts
 * the channels from USB 1 up). Never one holding a named or linked channel
 * or a mix unless `usbSend` names it; when none is free, the candidates for
 * the person to choose from.
 */
export function pickUsbSend(
  snapshot: RoutingSnapshot,
  request: UsbSendPickRequest,
): UsbSendPick {
  const { patch, guessed } = pickUsbSendPatch(snapshot)
  const names = xairNamesOf(snapshot)
  const ranked = Array.from({ length: XAIR_USB_SENDS }, (_, i) =>
    pickUsbSendRank(i + 1, xairSendOf(snapshot, i + 1, patch), names, request),
  )
  const notes: PlanText[] = []
  const warnings: PlanText[] = []
  const said = (c: UsbSendCandidate) => ({ carried: carriedText(c) })
  if (guessed.length) {
    warnings.push(text('warning.patchGuessed', { list: compactList(guessed) }))
  }

  if (request.usbSend !== undefined) {
    const c = ranked[request.usbSend - 1]
    if (!c)
      throw new MixingInputError(`X Air USB sends are 1-${XAIR_USB_SENDS}.`)
    if (request.claimed?.has(c.usb) && c.rank !== 1) {
      throw new MixingInputError(
        `USB ${c.usb} is in use by something else (another Host FX slot or a monitor): pick another USB send.`,
      )
    }
    if (c.loses.length) {
      warnings.push(
        text('warning.sendLosesTrack', { ...said(c), use: request.use }),
      )
    } else if (c.rank === 4) {
      warnings.push(text('warning.sendTaken', { ...said(c), use: request.use }))
    } else if (c.rank === 3) {
      notes.push(text('note.sendCarried', said(c)))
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
      text('warning.noSilentSend', { ...said(best), use: request.use }),
    )
  } else if (best.rank === 2) {
    notes.push(text('note.sendCarried', said(best)))
  }
  return { usb: best.usb, notes, warnings }
}
