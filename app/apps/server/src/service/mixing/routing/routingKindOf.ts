import type { RoutingKind } from './types'
import type { ConsoleKind } from '../types'

/** The practice mixer is an X32. */
export function routingKindOf(kind: ConsoleKind): RoutingKind {
  return kind === 'xair' ? 'xair' : 'x32'
}
