import type { NameOf } from './types'
import type { MixerOutputRef } from '../types'

const named = (base: string, name: string | undefined) =>
  name ? `${base} '${name}'` : base

/** A mix in words: "Main L", "Bus 3 'Monitor L'", "Matrix 2". */
export function mixLabel(
  ref: MixerOutputRef,
  nameOf: NameOf = () => undefined,
): string {
  switch (ref.kind) {
    case 'main-l':
      return 'Main L'
    case 'main-r':
      return 'Main R'
    case 'main-c':
      return 'Main C/mono'
    case 'main-lr':
      return 'Main L+R'
    case 'bus':
      return named(`Bus ${ref.number}`, nameOf('bus', ref.number ?? 0))
    case 'matrix':
      return named(`Matrix ${ref.number}`, nameOf('matrix', ref.number ?? 0))
    case 'usb-interface':
      return `Interface out ${ref.number}`
    default:
      return `Output ${ref.number ?? ''}`.trim()
  }
}
