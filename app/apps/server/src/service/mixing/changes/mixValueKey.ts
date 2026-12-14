import type { MixTarget, MixValue } from '../types'

function targetKey(target: MixTarget): string {
  switch (target.kind) {
    case 'main':
      return 'main'
    case 'send':
      return `send:${target.channel}:${target.bus}`
    default:
      return `${target.kind}:${target.number}`
  }
}

/** One parameter's key, the same on every console: `channel:3:level`, `bus:2:on`, `send:1:5:level`, `main:on`. */
export function mixValueKey(
  target: MixTarget,
  param: MixValue['param'],
): string {
  return `${targetKey(target)}:${param}`
}
