import type { MixTarget, MixValue } from '../types'

export interface MixParam {
  target: MixTarget
  param: MixValue['param']
}

const toParam = (name: string): MixValue['param'] =>
  name === 'on' ? 'on' : 'level'

/**
 * The mix parameter an OSC address holds (the inverse of mixValueAddress):
 * a strip's or a send's mute switch or level, on an X32 or an X Air; null
 * for every other address.
 */
export function mixParamOfAddress(address: string): MixParam | null {
  const channel = /^\/ch\/(\d{2})\/mix\/(on|fader)$/.exec(address)
  if (channel?.[1] && channel[2]) {
    return {
      target: { kind: 'channel', number: Number(channel[1]) },
      param: toParam(channel[2]),
    }
  }
  const send = /^\/ch\/(\d{2})\/mix\/(\d{2})\/(on|level)$/.exec(address)
  if (send?.[1] && send[2] && send[3]) {
    return {
      target: { kind: 'send', channel: Number(send[1]), bus: Number(send[2]) },
      param: toParam(send[3]),
    }
  }
  const bus = /^\/bus\/(\d{1,2})\/mix\/(on|fader)$/.exec(address)
  if (bus?.[1] && bus[2]) {
    return {
      target: { kind: 'bus', number: Number(bus[1]) },
      param: toParam(bus[2]),
    }
  }
  const main = /^\/(?:main\/st|lr)\/mix\/(on|fader)$/.exec(address)
  if (main?.[1]) return { target: { kind: 'main' }, param: toParam(main[1]) }
  return null
}
