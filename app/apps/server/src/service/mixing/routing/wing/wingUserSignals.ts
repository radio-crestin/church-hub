import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingSnapshot } from '../types'

/** A WING's user signals: a strip's own sound as a source that any output can carry. */
export const WING_USER_SIGNALS = 24

export interface WingStripTap {
  /** CH, AUX, BUS, MAIN or MTX. */
  kind: string
  number: number
  /** Before or after its fader. */
  tap: 'PRE' | 'POST'
}

export const wingUserAddress = (signal: number) => {
  const at = `/routing/user/${pad2(signal)}`
  return {
    grp: `${at}/grp`,
    in: `${at}/in`,
    tap: `${at}/tap`,
    lr: `${at}/lr`,
  }
}

export const wingUserAddresses = (): string[] =>
  Array.from({ length: WING_USER_SIGNALS }, (_, i) =>
    Object.values(wingUserAddress(i + 1)),
  ).flat()

/** The strip a user signal gives, both its sides; null when it gives none, or one side only. */
export function wingStripTapAt(
  values: RoutingSnapshot['values'],
  signal: number,
): WingStripTap | null {
  const at = wingUserAddress(signal)
  const kind = values[at.grp]
  if (kind === undefined || kind === 'OFF' || values[at.lr] !== 'L+R') {
    return null
  }
  return {
    kind: String(kind),
    number: Number(values[at.in]),
    tap: values[at.tap] === 'PRE' ? 'PRE' : 'POST',
  }
}
