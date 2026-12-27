import type { MixParam, MixTarget } from '../types'

/** A target's key, the same on every console: `channel:3`, `send:1:5`, `fx:2`, `main`, `console`, `hostfx:<console>:<slot>:<effect>`, `broadcast:[<mixer>:]<node>[:<name>][:<insert>]`, `mixer:<id>`. */
export function mixTargetKey(target: MixTarget): string {
  switch (target.kind) {
    case 'main':
    case 'console':
      return target.kind
    case 'send':
      return `send:${target.channel}:${target.bus}`
    case 'hostfx':
      return `hostfx:${target.console}:${target.slot}${target.effect ? `:${target.effect}` : ''}`
    case 'broadcast':
      return `broadcast:${target.mixer ? `${target.mixer}:` : ''}${target.node}${target.name === undefined ? '' : `:${target.name}`}${target.insert ? `:${target.insert}` : ''}`
    case 'mixer':
      return `mixer:${target.id}`
    default:
      return `${target.kind}:${target.number}`
  }
}

/** One parameter's key, the same on every console: `channel:3:level`, `bus:2:on`, `send:1:5:level`, `channel:1:eq/2/g`, `console:/config/mute/1`. */
export function mixValueKey(target: MixTarget, param: MixParam): string {
  return `${mixTargetKey(target)}:${param}`
}
