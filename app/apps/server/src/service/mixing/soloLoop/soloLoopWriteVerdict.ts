import { pad2, soloSwitchStrip } from '@church-hub/mixer-osc'

import { dcaList } from './dcaList'
import { isOn } from './isOn'
import { mainAssign } from './mainAssign'
import { soloLoopSends } from './soloLoopSends'
import type { AddressWrite, SoloLoopVerdict } from './types'
import { mixerFamily } from '../family/mixerFamily'
import { type PlanParam, type PlanText, text } from '../planText/planText'
import type { ConsoleKind } from '../types'

const ok: SoloLoopVerdict = { refusal: null, conflict: null, warning: null }
/** Refused: in English for agents and the change log, and as the plan's conflict in the person's language. */
const refuse = (
  refusal: string,
  key: string,
  params: Record<string, PlanParam>,
): SoloLoopVerdict => ({
  refusal,
  conflict: text(`conflict.soloLoop.${key}`, params),
  warning: null,
})
const chText = (chs: number[]): PlanText =>
  chs.length === 1
    ? text('label.ch', { n: chs[0] as number })
    : text('label.channels', { list: chs.join(', ') })

const SEND_LABELS = {
  bus: 'label.bus',
  fxsend: 'label.fxSend',
  matrix: 'label.matrix',
  extramain: 'label.extraMain',
} as const

const level = (value: AddressWrite['value']) =>
  typeof value === 'number' ? value : -90

/**
 * What one write would do to the loop. `loopSends`: the USB sends whose re-routing would leave Listen deaf (from the
 * routing; [] when the write can't), so moving one is caught.
 */
export function soloLoopWriteVerdict(
  { address, value }: AddressWrite,
  channels: number[],
  kind: ConsoleKind,
  loopSends: number[],
): SoloLoopVerdict {
  if (channels.length === 0) return ok
  // X Air: a send's source or tap; WING: its group or number; X32: the card block a send sits in. Either way the loop stops reaching the computer.
  const send = /^\/routing\/usb\/(\d\d)\/(?:src|pos|grp|in)$/.exec(address)
  const card = /^\/config\/routing\/CARD\/(\d+)-(\d+)$/.exec(address)
  if (send || card) {
    const hit = send
      ? loopSends.filter((usb) => usb === Number(send[1]))
      : loopSends.filter(
          (usb) => usb >= Number(card?.[1]) && usb <= Number(card?.[2]),
        )
    return hit.length
      ? refuse(
          `USB send ${hit.join(', ')} carries the solo loop: re-routing it leaves Listen deaf.`,
          'usbSend',
          { list: hit.join(', ') },
        )
      : ok
  }
  // X32: the loop channels' own input block; re-pointing it takes the phones loop away.
  const inBlock = /^\/config\/routing\/(?:IN|PLAY)\/(\d+)-(\d+)$/.exec(address)
  if (inBlock) {
    const held = channels.filter(
      (c) => c >= Number(inBlock[1]) && c <= Number(inBlock[2]),
    )
    return held.length
      ? refuse(
          `Ch ${held.join(', ')} is the solo loop: input block ${inBlock[1]}-${inBlock[2]} carries it, and re-patching the block takes the phones loop away.`,
          'inBlock',
          {
            strip: chText(held),
            from: Number(inBlock[1]),
            to: Number(inBlock[2]),
          },
        )
      : ok
  }
  // Soloing a loop channel puts the loop on the phones, which the loop records: it rings up to full scale.
  const solo = /^\/-stat\/solosw\/(\d\d)$/.exec(address)
  if (solo) {
    const strip = soloSwitchStrip(mixerFamily(kind), Number(solo[1]))?.strip
    const number = strip?.kind === 'channel' ? strip.number : undefined
    return number !== undefined && channels.includes(number) && isOn(value)
      ? refuse(
          `Ch ${number} is the solo loop: soloing it feeds the phones into the loop itself, which rings up to full scale.`,
          'solo',
          { strip: chText([number]) },
        )
      : ok
  }
  const ch = Number(/^\/ch\/(\d{1,2})\//.exec(address)?.[1])
  if (!ch || !channels.includes(ch)) return ok
  const rest = address.slice(`/ch/${pad2(ch)}/`.length)
  const sendLevel = /^mix\/(\d\d|m[x]?\d)\/level$/.exec(rest)
  const sendOn = /^mix\/(\d\d|m[x]?\d)\/on$/.exec(rest)
  const sendOf = (index: string) =>
    soloLoopSends(kind).find((s) => s.index === index)
  const sendName = (index: string) => sendOf(index)?.what ?? `send ${index}`
  const sendText = (index: string): PlanParam => {
    const to = sendOf(index)?.to
    if (!to) return index
    return text(SEND_LABELS[to.kind], { n: to.number })
  }
  const strip = chText([ch])
  const loop = `Ch ${ch} is the solo loop`
  if (rest === `mix/${mainAssign(kind)}` && isOn(value)) {
    return refuse(
      `${loop}: assigning it to the main feeds the phones back into themselves.`,
      'main',
      { strip },
    )
  }
  if (sendLevel && level(value) > -90) {
    return refuse(
      `${loop}: a send to ${sendName(sendLevel[1] as string)} feeds the phones back round (a pre-fader send does it even while the channel is muted).`,
      'send',
      { strip, to: sendText(sendLevel[1] as string) },
    )
  }
  if (sendOn && isOn(value)) {
    return refuse(
      `${loop}: switching on its send to ${sendName(sendOn[1] as string)} feeds the phones back round.`,
      'sendOn',
      { strip, to: sendText(sendOn[1] as string) },
    )
  }
  if (rest === 'preamp/rtnsw' && isOn(value)) {
    return refuse(
      `${loop}: playing its USB return instead of its input leaves nothing listening to the phones.`,
      'usbReturn',
      { strip },
    )
  }
  if (/^config\/(?:insrc|source|(?:src|alt)(?:grp|in)|altsrc)$/.test(rest)) {
    return refuse(
      `${loop}: re-patching its input takes the phones loop away.`,
      'input',
      { strip },
    )
  }
  if ((rest === 'grp/dca' || rest === 'dcas') && dcaList(value).length > 0) {
    return refuse(
      `${loop}: in a DCA, unmuting that DCA unmutes the loop.`,
      'dca',
      { strip },
    )
  }
  if (rest === 'mix/on' && isOn(value)) {
    return {
      refusal: null,
      conflict: null,
      warning: `${loop}: unmuting it lets the phones loop through wherever the channel goes. It stays in no mix, so nothing feeds back, but it's meant to stay muted.`,
    }
  }
  return ok
}
