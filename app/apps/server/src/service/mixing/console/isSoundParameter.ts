import type { ParameterMetadata } from '@church-hub/mixer-osc'

/**
 * Whether a reported address is part of the mix the operator owns: the
 * console's own state (`/-stat/*` like solo and the selected strip,
 * `/-prefs/*`, `/-show/*`) and read-only values are not, so they are never
 * logged, locked or undone.
 */
export function isSoundParameter(
  address: string,
  meta: ParameterMetadata | undefined,
): boolean {
  return !address.startsWith('/-') && !meta?.readonly
}
