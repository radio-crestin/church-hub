import type { MixTarget, MixValue } from '../types'

function targetKey(target: MixTarget): string {
  switch (target.kind) {
    case 'main':
    case 'console':
      return target.kind
    case 'send':
      return `send:${target.channel}:${target.bus}`
    default:
      return `${target.kind}:${target.number}`
  }
}

/** One parameter's key, the same on every console: `channel:3:level`, `bus:2:on`, `send:1:5:level`, `main:on`, `channel:3:eq/1/g`, `console:dca/1/fader`. */
export function mixValueKey(
  target: MixTarget,
  param: MixValue['param'],
): string {
  return `${targetKey(target)}:${param}`
}
