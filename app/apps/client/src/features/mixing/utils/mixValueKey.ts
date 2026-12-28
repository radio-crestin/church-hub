import type { MixTarget, MixValue } from '../types'

/** One key per target, as the server's mixTargetKey: `channel:3`, `send:1:5`, `fx:2`, `main`, `hostfx:<console>:<slot>:<effect>`, `broadcast:[<mixer>:]<node>[:<name>][:<insert>]`, `mixer:<id>`. */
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

/** One key per parameter, e.g. `channel:3:on`, `send:1:5:level`, `channel:1:eq/2/g`. */
export function mixValueKey({
  target,
  param,
}: Pick<MixValue, 'target' | 'param'>): string {
  return `${mixTargetKey(target)}:${param}`
}
