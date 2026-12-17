import type { MixParam } from '../types'

/** One key per parameter, the server's (mixValueKey): `channel:3:on`, `send:1:5:level`, `channel:3:eq/1/g`, `console:dca/1/fader`. */
export function mixValueKey({ target, param }: MixParam): string {
  switch (target.kind) {
    case 'main':
    case 'console':
      return `${target.kind}:${param}`
    case 'send':
      return `send:${target.channel}:${target.bus}:${param}`
    default:
      return `${target.kind}:${target.number}:${param}`
  }
}
