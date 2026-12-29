import type { MixParam, MixTarget, StripKind, StripTarget } from '../types'

export interface MixParamRef {
  target: MixTarget
  param: MixParam
}

type NumberedKind = Exclude<StripKind, 'main'>

const STRIP_KINDS: Record<string, NumberedKind> = {
  ch: 'channel',
  auxin: 'auxin',
  fxrtn: 'fxreturn',
  rtn: 'fxreturn',
  bus: 'bus',
  fxsend: 'fxsend',
  mtx: 'matrix',
  main: 'extramain',
  dca: 'dca',
}

/** The short names of a strip's main parameters (mixParamAddress's inverse). */
function stripParam(kind: StripKind, path: string): MixParam {
  if (path === 'config/name') return 'name'
  if (path === 'config/color') return 'color'
  const [on, level] = kind === 'dca' ? ['on', 'fader'] : ['mix/on', 'mix/fader']
  if (path === on) return 'on'
  if (path === level) return 'level'
  return path
}

function stripOf(head: string, number: string): StripTarget | null {
  if (head === 'rtn' && number === 'aux') return { kind: 'auxin', number: 1 }
  const kind = STRIP_KINDS[head]
  return kind ? { kind, number: Number(number) } : null
}

/**
 * The target and parameter an OSC address holds, on an X32 or an X Air (the
 * inverse of mixParamAddress): a strip's, a channel's send, an effect's or a
 * preamp's; any other address is the console's own (`console`).
 */
export function mixParamOfAddress(address: string): MixParamRef {
  const send = /^\/ch\/(\d{2})\/mix\/(\d{2})\/(\w+)$/.exec(address)
  if (send?.[1] && send[2] && send[3]) {
    return {
      target: { kind: 'send', channel: Number(send[1]), bus: Number(send[2]) },
      param: send[3],
    }
  }
  const main = /^\/(?:main\/(?:st|1)|lr)\/(.+)$/.exec(address)
  if (main?.[1])
    return { target: { kind: 'main' }, param: stripParam('main', main[1]) }
  const strip = /^\/([a-z]+)\/(\d+|aux)\/(.+)$/.exec(address)
  if (strip?.[1] && strip[2] && strip[3]) {
    const [, head, number, path] = strip
    if (head === 'fx')
      return { target: { kind: 'fx', number: Number(number) }, param: path }
    if (head === 'headamp') {
      return {
        target: { kind: 'headamp', number: Number(number) },
        param: path,
      }
    }
    const target = stripOf(head, number)
    if (target) return { target, param: stripParam(target.kind, path) }
  }
  return { target: { kind: 'console' }, param: address }
}
