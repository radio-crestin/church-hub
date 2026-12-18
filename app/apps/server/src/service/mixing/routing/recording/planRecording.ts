import { xairTapIsSocket } from '@church-hub/mixer-osc'

import { inputLabel } from './inputLabel'
import { inputsText } from './inputsText'
import { missingWhy } from './missingWhy'
import { patchHash } from './patchHash'
import { trackChannels } from './trackChannels'
import { trackCovers } from './trackCovers'
import type {
  PlannedTrack,
  PlanOptions,
  PlanSend,
  RecordingPlan,
  RecordingProposal,
} from './types'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { describeSendCarries } from '../describeSendCarries'
import { RECORD_TAPS } from '../recordTaps'
import { sendInputLabel } from '../sendInputLabel'
import { socketCarried } from '../socketCarried'
import type {
  ChannelNames,
  RoutingChange,
  RoutingSnapshot,
  SendCarries,
} from '../types'
import { USB_CHANNELS } from '../usbChannels'
import { xairAddress } from '../xairAddresses'
import { xairPatchOf } from '../xairPatchOf'
import { xairSendCarries } from '../xairSendCarries'

interface Send {
  usb: number
  sourceAddress: string
  tapAddress: string
  src: string | number | undefined
  tap: string | number | undefined
  carries: SendCarries
}

type Wording = { why: PlanText; changesContent: boolean; recommended: boolean }

/**
 * What an X Air multitrack records from the USB sends as they are: each send that carries a channel (at a channel
 * tap) or a socket (at AIN) is a track, named after the channels whose signal it is; sends that carry a mix (Main
 * L/R for a stream, a bus, an FX) are kept as they are and not recorded. Changes that would help (a missing channel
 * on a free send; with sockets asked for, a send's tap to AIN) are offered one by one, each saying what the send
 * carries before and after, and decided by the choice remembered for the console while it still applies. One track
 * per channel at tap IN is the default: as raw as the socket, after the patch.
 */
export function planRecording(
  snapshot: RoutingSnapshot,
  options: PlanOptions,
): RecordingPlan {
  const source = options.source ?? 'channels'
  const reserved = options.reserved ?? new Set<string>()
  const carried = Math.min(options.carried, USB_CHANNELS.xair)
  const patch = xairPatchOf(snapshot)
  const patchKnown = [...patch.values()].some((index) => index !== undefined)
  const hash = patchHash(snapshot)
  const names: ChannelNames = {}
  for (const [key, name] of Object.entries(options.names ?? {})) {
    if (name) names[Number(key)] = name
  }
  const chosen = options.chosen?.length ? new Set(options.chosen) : null
  const carriesOf = (
    src: string | number | undefined,
    tap: string | number | undefined,
  ) => xairSendCarries(src, tap, patch, snapshot)
  const words = (carries: SendCarries, named = true) =>
    describeSendCarries(carries, named ? names : undefined)
  const trackOf = (usb: number, carries: SendCarries): PlannedTrack => {
    const channels = trackChannels(carries, patchKnown)
    const named = channels
      .map((c) => options.names?.[String(c)])
      .filter((n): n is string => !!n)
    const input = sendInputLabel(carries)
    return {
      usb,
      input,
      channels,
      label: words(carries),
      name: named.length
        ? [...new Set(named)].join(' / ')
        : channels.length
          ? channels.map((c) => inputLabel(c)).join(', ')
          : input,
      covers: trackCovers(carries, source, patchKnown),
    }
  }

  const sends: Send[] = Array.from({ length: USB_CHANNELS.xair }, (_, i) => {
    const usb = i + 1
    const sourceAddress = xairAddress.sendSource(usb)
    const tapAddress = xairAddress.sendTap(usb)
    const src = snapshot.values[sourceAddress]
    const tap = snapshot.values[tapAddress]
    return {
      usb,
      sourceAddress,
      tapAddress,
      src,
      tap,
      carries: carriesOf(src, tap),
    }
  })

  // Which recorded sends give a track, and which are free to take a missing channel (a duplicate, or one not chosen).
  const covered = new Set<number>()
  const seen = new Set<string>()
  const recorded: Array<{ send: Send; track: PlannedTrack }> = []
  const free: Send[] = []
  const kept: RecordingPlan['kept'] = []
  const planSends: PlanSend[] = []
  const keep = (row: PlanSend, label: string, why: PlanText) => {
    kept.push({ usb: row.usb, label, why })
    row.kept = why
  }
  for (const send of sends.slice(0, carried)) {
    const { usb, carries } = send
    const row: PlanSend = {
      usb,
      now: words(carries),
      ...(send.tap !== undefined && { tap: String(send.tap) }),
    }
    planSends.push(row)
    if (reserved.has(send.sourceAddress)) {
      keep(
        row,
        carries.kind === 'mix' ? carries.label : words(carries),
        text('kept.held'),
      )
      continue
    }
    if (carries.kind === 'mix') {
      keep(
        row,
        carries.label,
        text(carries.label.startsWith('Main') ? 'kept.main' : 'kept.mix'),
      )
      continue
    }
    if (carries.kind === 'unknown') {
      keep(row, 'unknown', text('kept.unknown'))
      continue
    }
    const track = trackOf(usb, carries)
    const key = `${carries.kind}:${carries.src}`
    const duplicate =
      seen.has(key) ||
      (track.covers.length > 0 && track.covers.every((c) => covered.has(c)))
    const unchosen = chosen && !track.covers.some((c) => chosen.has(c))
    if (duplicate || unchosen) {
      free.push(send)
      row.kept = text(duplicate ? 'kept.duplicate' : 'kept.notChosen')
      continue
    }
    seen.add(key)
    for (const c of track.covers) covered.add(c)
    recorded.push({ send, track })
    row.track = track.name
  }

  const decide = (
    proposal: Omit<RecordingProposal, 'decided' | 'askAgain'>,
  ): RecordingProposal => {
    const approval = options.prefs?.approved.find((a) => a.id === proposal.id)
    if (approval) {
      if (approval.patchHash !== proposal.approval.patchHash) {
        return {
          ...proposal,
          askAgain: text('record.askAgainPatch'),
        }
      }
      if (
        approval.before !== proposal.approval.before ||
        approval.after !== proposal.approval.after
      ) {
        return {
          ...proposal,
          askAgain: text('record.askAgainCarries', {
            usb: proposal.usb,
            now: rawText(proposal.approval.before),
            then: rawText(approval.before),
          }),
        }
      }
      return { ...proposal, decided: 'approved' }
    }
    return options.prefs?.declined.includes(proposal.id)
      ? { ...proposal, decided: 'declined' }
      : proposal
  }
  const propose = (
    send: Send,
    kind: 'tap' | 'add',
    id: string,
    src: number,
    tap: string | undefined,
    wording: (before: string, after: string) => Wording,
  ): RecordingProposal => {
    const after = carriesOf(src, tap ?? send.tap)
    const before = words(send.carries)
    const afterText = words(after)
    const what = rawText(afterText)
    const changes: RoutingChange[] = []
    if (String(send.src) !== String(src)) {
      changes.push({
        address: send.sourceAddress,
        value: src,
        ...(send.src !== undefined && { from: send.src }),
        purpose: text('purpose.usbCarries', { usb: send.usb, what }),
      })
    }
    if (
      tap !== undefined &&
      send.tap !== undefined &&
      String(send.tap) !== tap
    ) {
      changes.push({
        address: send.tapAddress,
        value: tap,
        from: send.tap,
        purpose: text('purpose.usbTaps', { usb: send.usb, tap, what }),
      })
    }
    const tapPart = changes.find((c) => c.address === send.tapAddress)
    const srcPart = changes.find((c) => c.address === send.sourceAddress)
    const how = [
      tapPart && `tap ${tapPart.from} → ${tapPart.value}`,
      srcPart && kind === 'tap' && `src ${srcPart.from} → ${srcPart.value}`,
    ]
      .filter(Boolean)
      .join(', ')
    return decide({
      id,
      kind,
      usb: send.usb,
      changes,
      before,
      after: afterText,
      track: trackOf(send.usb, after),
      ...wording(before, afterText),
      title: `USB ${send.usb}: ${before} ⇒ ${afterText}${how ? ` (${how})` : ''}`,
      approval: {
        id,
        before: words(send.carries, false),
        after: words(after, false),
        patchHash: hash,
      },
    })
  }

  const proposals: RecordingProposal[] = []
  // Inputs to record that no recorded send carries: onto free sends, never onto a mix.
  const wanted = chosen
    ? [...chosen].sort((a, b) => a - b)
    : Array.from({ length: USB_CHANNELS.xair }, (_, i) => i + 1)
  const placed = new Set<number>()
  for (const input of wanted.filter((i) => !covered.has(i))) {
    const send = free.shift()
    if (!send) break
    // Channel N at IN, or socket In N at AIN: src N - 1 either way, read through the tap.
    const tap = send.tap === undefined ? undefined : RECORD_TAPS[source]
    proposals.push(
      propose(
        send,
        'add',
        `add:${input}@${send.usb}`,
        input - 1,
        tap,
        (before, after) => ({
          why: chosen
            ? text('record.addChosen', { after: rawText(after) })
            : text('record.addDuplicate', {
                after: rawText(after),
                usb: send.usb,
                before: rawText(before),
              }),
          changesContent: true,
          recommended: true,
        }),
      ),
    )
    placed.add(input)
  }

  // Recording sockets: the sends at a channel tap move to AIN, and to the channel's socket so they still carry it.
  if (source === 'sockets') {
    for (const { send } of recorded) {
      const { carries } = send
      if (
        carries.kind !== 'channel' ||
        send.tap === undefined ||
        xairTapIsSocket(send.tap) ||
        reserved.has(send.tapAddress)
      ) {
        continue
      }
      const socket = socketCarried(carries)
      const keeps = socket !== undefined && patchKnown
      const src = socket !== undefined ? socket - 1 : carries.src
      proposals.push(
        propose(
          send,
          'tap',
          `tap:${send.usb}`,
          src,
          RECORD_TAPS.sockets,
          (before, after) => {
            const channel = carries.channel
            const reason =
              carries.usbReturn !== undefined
                ? text('record.reasonPlaysUsb', {
                    channel,
                    usb: carries.usbReturn,
                  })
                : socket === undefined
                  ? text(
                      carries.aux
                        ? 'record.reasonAuxIn'
                        : 'record.reasonNoSocket',
                      { channel, usb: send.usb, socket: carries.src + 1 },
                    )
                  : text('record.reasonPatchUnknown')
            return keeps
              ? {
                  why:
                    src !== carries.src
                      ? text('record.socketMoved', {
                          socket: socket as number,
                          channel,
                          from: carries.src,
                          to: src,
                          fromSocket: carries.src + 1,
                        })
                      : text('record.socket', {
                          socket: socket as number,
                          channel,
                        }),
                  changesContent: false,
                  recommended: true,
                }
              : {
                  why: text('record.changesSend', {
                    usb: send.usb,
                    before: rawText(before),
                    after: rawText(after),
                    reason,
                  }),
                  changesContent: true,
                  recommended: false,
                }
          },
        ),
      )
    }
  }
  proposals.sort(
    (a, b) =>
      Number(b.changesContent && !b.recommended) -
        Number(a.changesContent && !a.recommended) ||
      a.usb - b.usb ||
      a.kind.localeCompare(b.kind),
  )

  const notes: PlanText[] = []
  if (
    source === 'channels' &&
    recorded.some(
      ({ send }) =>
        send.carries.kind === 'channel' || send.carries.kind === 'aux-return',
    )
  ) {
    notes.push(text('record.followsReturn'))
  }

  const plan: RecordingPlan = {
    source,
    tracks: recorded.map(({ track }) => track),
    sends: planSends,
    kept,
    proposals,
    notes,
    patchHash: hash,
    wanted,
  }
  const missing = wanted.filter((i) => !covered.has(i) && !placed.has(i))
  if (missing.length) {
    plan.missing = {
      inputs: missing,
      labels: inputsText(missing, source),
      why: missingWhy(carried, options.carriedWhy, kept),
    }
  }
  return plan
}
