import { check } from './check'
import type { PlanBuilder } from './PlanBuilder'
import { usbReturnListeners } from '../../routing/usbReturnListeners'
import { xairNamesOf } from '../../routing/xairNamesOf'
import type { PlanContext } from '../types'

/**
 * The aligned USB pair an FX return plays (odd first: 1-2 … 17-18): one no
 * strip plays and no other slot writes. Preferred: a pair whose channels'
 * own strips are unnamed and unlinked, from the top down, 17-18 (the aux
 * return's own pair) last. `given`: the person's pair, kept whatever it carries.
 */
export function pickReturnPair(
  plan: PlanBuilder,
  strip: number,
  context: PlanContext,
  given?: number,
): { usb?: number; candidates: { usb: number; carries: string }[] } {
  if (given !== undefined) {
    check(
      Number.isInteger(given) && given % 2 === 1 && given >= 1 && given <= 17,
      'An FX return plays an aligned USB pair: give its odd channel, 1-17 (13 = USB 13-14).',
    )
  }
  const snapshot = plan.snapshot
  const names = xairNamesOf(snapshot)
  const linked = new Set((context.links ?? []).map((l) => l.channel))
  const carries = (u: number): string[] => [
    ...usbReturnListeners(snapshot, [u, u + 1], strip).map(
      (l) => `${l.label} plays USB ${l.plays.join('-')}`,
    ),
    ...(context.otherSlots ?? [])
      .filter((s) => s.engine.outputs.some((o) => o === u || o === u + 1))
      .map((s) => `host FX slot "${s.name}" writes it`),
  ]
  const pairs = Array.from({ length: 9 }, (_, i) => 2 * i + 1)
  const candidates = pairs.map((u) => ({
    usb: u,
    carries: carries(u).join(', ') || 'free',
  }))
  if (given !== undefined) return { usb: given, candidates }
  const owners = (u: number) =>
    [u, u + 1].filter((c) => c <= 16 && (names[c] || linked.has(c))).length
  const free = pairs
    .filter((u) => carries(u).length === 0)
    .sort(
      (a, b) =>
        owners(a) - owners(b) || Number(a === 17) - Number(b === 17) || b - a,
    )
  return { usb: free[0], candidates }
}
