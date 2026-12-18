import { pad2, soloSwitchStrip } from '@church-hub/mixer-osc'

import { dcaList } from './dcaList'
import { isOn } from './isOn'
import { mainAssign } from './mainAssign'
import { soloLoopSends } from './soloLoopSends'
import type { AddressWrite, SoloLoopVerdict } from './types'
import type { ConsoleKind } from '../types'

const ok: SoloLoopVerdict = { refusal: null, warning: null }
const refuse = (refusal: string): SoloLoopVerdict => ({
  refusal,
  warning: null,
})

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
  // X Air: a send's source or tap; X32: the card block a send sits in. Either way the loop stops reaching the computer.
  const send = /^\/routing\/usb\/(\d\d)\/(?:src|pos)$/.exec(address)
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
        )
      : ok
  }
  // Soloing a loop channel puts the loop on the phones, which the loop records: it rings up to full scale.
  const solo = /^\/-stat\/solosw\/(\d\d)$/.exec(address)
  if (solo) {
    const model = kind === 'xair' ? 'xair' : 'x32'
    const strip = soloSwitchStrip(model, Number(solo[1]))?.strip
    const number = strip?.kind === 'channel' ? strip.number : undefined
    return number !== undefined && channels.includes(number) && isOn(value)
      ? refuse(
          `Ch ${number} is the solo loop: soloing it feeds the phones into the loop itself, which rings up to full scale.`,
        )
      : ok
  }
  const ch = Number(/^\/ch\/(\d{1,2})\//.exec(address)?.[1])
  if (!ch || !channels.includes(ch)) return ok
  const rest = address.slice(`/ch/${pad2(ch)}/`.length)
  const sendLevel = /^mix\/(\d\d)\/level$/.exec(rest)
  const sendOn = /^mix\/(\d\d)\/on$/.exec(rest)
  const sendName = (index: string) =>
    soloLoopSends(kind).find((s) => s.index === index)?.what ?? `send ${index}`
  const loop = `Ch ${ch} is the solo loop`
  if (rest === `mix/${mainAssign(kind)}` && isOn(value)) {
    return refuse(
      `${loop}: assigning it to the main feeds the phones back into themselves.`,
    )
  }
  if (sendLevel && level(value) > -90) {
    return refuse(
      `${loop}: a send to ${sendName(sendLevel[1] as string)} feeds the phones back round (a pre-fader send does it even while the channel is muted).`,
    )
  }
  if (sendOn && isOn(value)) {
    return refuse(
      `${loop}: switching on its send to ${sendName(sendOn[1] as string)} feeds the phones back round.`,
    )
  }
  if (rest === 'preamp/rtnsw' && isOn(value)) {
    return refuse(
      `${loop}: playing its USB return instead of its input leaves nothing listening to the phones.`,
    )
  }
  if (rest === 'config/insrc' || rest === 'config/source') {
    return refuse(`${loop}: re-patching its input takes the phones loop away.`)
  }
  if ((rest === 'grp/dca' || rest === 'dcas') && dcaList(value).length > 0) {
    return refuse(`${loop}: in a DCA, unmuting that DCA unmutes the loop.`)
  }
  if (rest === 'mix/on' && isOn(value)) {
    return {
      refusal: null,
      warning: `${loop}: unmuting it lets the phones loop through wherever the channel goes. It stays in no mix, so nothing feeds back, but it's meant to stay muted.`,
    }
  }
  return ok
}
