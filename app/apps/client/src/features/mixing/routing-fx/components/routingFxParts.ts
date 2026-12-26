/**
 * Routing & FX's sections, in the rail's order. Kept apart from what each
 * one shows (routingFxSections.ts), as Setup's are (setupSectionKeys.ts).
 */
export const ROUTING_FX_PARTS = [
  'routing',
  'effects',
  'snapshots',
  'meters',
  'preferences',
] as const

export type RoutingFxPart = (typeof ROUTING_FX_PARTS)[number]

export function isRoutingFxPart(value: unknown): value is RoutingFxPart {
  return ROUTING_FX_PARTS.includes(value as RoutingFxPart)
}
