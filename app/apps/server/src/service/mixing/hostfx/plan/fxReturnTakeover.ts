import { pad2 } from '@church-hub/mixer-osc'

import { FALLBACK_NAME } from './fallbackPlate'
import type { PlanBuilder } from './PlanBuilder'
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
): { occupied: string[]; loops: string[] } {
  const value = (address: string) => plan.value(address)
  const level = (address: string) => Number(value(address) ?? -90)
  const type = value(`/fx/${n}/type`)
  const effect = type ? `FX ${n} (${type})` : `FX ${n}`
  plan.notes.push(
    `FX return ${n} stops playing the console's ${effect} and plays USB ${plays.join('-')} (the host effect). FX ${n} keeps running but is not heard; removing the slot puts it back.`,
  )
  const backup = [
    value(`/rtn/${n}/config/name`),
    value(`/fxsend/${n}/config/name`),
  ].includes(FALLBACK_NAME)
  const occupied: string[] = []
  if (request.fxSend === n) {
    if (backup) {
      plan.notes.push(
        `FX ${n} is the backup plate: if the computer stops, switch /rtn/${n}/preamp/rtnsw OFF and the same return plays it again.`,
      )
    }
  } else {
    const fed = Array.from({ length: 16 }, (_, i) => i + 1).filter(
      (ch) => level(`/ch/${pad2(ch)}/mix/${pad2(6 + n)}/level`) > -90,
    )
    const why = [
      ...(value(`/rtn/${n}/mix/on`) === 'ON' &&
      level(`/rtn/${n}/mix/fader`) > -90
        ? ['unmuted with its fader up']
        : []),
      ...(fed.length ? [`ch ${compactList(fed)} send to FX ${n}`] : []),
      ...(backup ? [`FX ${n} is kept there as the backup plate`] : []),
    ]
    if (why.length) {
      occupied.push(
        `FX return ${n} is in use (${why.join('; ')}): it plays ${effect} now, and the host effect would replace it.`,
      )
    }
  }
  const feed =
    request.bus !== undefined
      ? { send: request.bus, label: `Bus ${request.bus}` }
      : { send: 6 + (request.fxSend ?? 0), label: `FX send ${request.fxSend}` }
  const loops =
    level(`/rtn/${n}/mix/${pad2(feed.send)}/level`) > -90
      ? [
          `FX return ${n} sends to ${feed.label}, which feeds the effect: it would feed itself. Turn that send off first.`,
        ]
      : []
  return { occupied, loops }
}
