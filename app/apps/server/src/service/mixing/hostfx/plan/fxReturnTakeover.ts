import { pad2 } from '@church-hub/mixer-osc'

import { FALLBACK_NAME } from './fallbackPlate'
import type { PlanBuilder } from './PlanBuilder'
import { type PlanText, text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import { compactList } from '../../routing/compactList'
import type { HostFxRequest } from '../types'

/**
 * What taking X Air FX return N means: it stops playing the console's FX N
 * (which keeps running, unheard, until the slot goes). In use (the person's
 * confirmation needed) when its return is up and unmuted, channels send to
 * FX N, or it is the backup plate; unless the slot replaces FX N itself (fed
 * by FX send N). A return that sends to what feeds the slot would feed the
 * effect back into itself: a conflict.
 */
export function fxReturnTakeover(
  plan: PlanBuilder,
  n: number,
  plays: number[],
  request: HostFxRequest,
): { occupied: PlanText[]; loops: PlanText[] } {
  const value = (address: string) => plan.value(address)
  const level = (address: string) => Number(value(address) ?? -90)
  const type = value(`/fx/${n}/type`)
  const effect = type
    ? text('label.fxTyped', { n, type: String(type) })
    : text('label.fx', { n })
  plan.notes.push(
    text('note.fxReturnTaken', { n, effect, usb: usbText(plays) }),
  )
  const backup = [
    value(`/rtn/${n}/config/name`),
    value(`/fxsend/${n}/config/name`),
  ].includes(FALLBACK_NAME)
  const occupied: PlanText[] = []
  if (request.fxSend === n) {
    if (backup) {
      plan.notes.push(text('note.backupPlate', { n }))
    }
  } else {
    const fed = Array.from({ length: 16 }, (_, i) => i + 1).filter(
      (ch) => level(`/ch/${pad2(ch)}/mix/${pad2(6 + n)}/level`) > -90,
    )
    const why = [
      ...(value(`/rtn/${n}/mix/on`) === 'ON' &&
      level(`/rtn/${n}/mix/fader`) > -90
        ? [text('why.faderUp')]
        : []),
      ...(fed.length
        ? [text('why.sendToFx', { list: compactList(fed), n })]
        : []),
      ...(backup ? [text('why.backupPlate', { n })] : []),
    ]
    if (why.length) {
      occupied.push(text('occupied.fxReturn', { n, why, effect }))
    }
  }
  const feed =
    request.bus !== undefined
      ? { send: request.bus, label: text('label.bus', { n: request.bus }) }
      : {
          send: 6 + (request.fxSend ?? 0),
          label: text('label.fxSend', { n: request.fxSend ?? 0 }),
        }
  const loops =
    level(`/rtn/${n}/mix/${pad2(feed.send)}/level`) > -90
      ? [text('conflict.feedsItself', { n, feed: feed.label })]
      : []
  return { occupied, loops }
}
