import type { MixValue } from '../types'

/** One key per parameter, e.g. `channel:3:on` or `send:1:5:level`. */
export function mixValueKey({ target, param }: MixValue): string {
  switch (target.kind) {
    case 'main':
      return `main:${param}`
    case 'send':
      return `send:${target.channel}:${target.bus}:${param}`
    default:
      return `${target.kind}:${target.number}:${param}`
  }
}
