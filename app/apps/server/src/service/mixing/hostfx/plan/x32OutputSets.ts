import { pad2 } from '@church-hub/mixer-osc'

/** X32 output sets a card block can carry, each a run of outputs whose source can be any bus. Preferred first. `key`: how the plan names its outputs (`label.output.p16`). */
export const X32_OUTPUT_SETS = [
  {
    source: 'P161-8',
    port: 'p16',
    first: 1,
    count: 8,
    key: 'p16',
  },
  {
    source: 'P169-16',
    port: 'p16',
    first: 9,
    count: 8,
    key: 'p16',
  },
  { source: 'OUT9-16', port: 'main', first: 9, count: 8, key: 'xlr' },
  { source: 'OUT1-8', port: 'main', first: 1, count: 8, key: 'xlr' },
  {
    source: 'AUX1-6/Mon',
    port: 'aux',
    first: 1,
    count: 6,
    key: 'aux',
  },
] as const

export type X32OutputSet = (typeof X32_OUTPUT_SETS)[number]

/** The source address of output `index` (0-based) of a set: `/outputs/p16/09/src`. */
export function x32OutputAddress(set: X32OutputSet, index: number): string {
  return `/outputs/${set.port}/${pad2(set.first + index)}/src`
}

/** 0 … count-1 */
export function x32OutputIndexes(set: X32OutputSet): number[] {
  return Array.from({ length: set.count }, (_, i) => i)
}

const setBySource = (source: string) =>
  X32_OUTPUT_SETS.find((s) => s.source === source) as X32OutputSet

/** Sets to borrow an output from when none is free: P16 first (least likely to feed someone), then aux, then XLR. */
export const X32_BORROW_SETS = [
  'P169-16',
  'P161-8',
  'AUX1-6/Mon',
  'OUT9-16',
  'OUT1-8',
].map(setBySource)

/** Outputs to borrow, in order: P16 16 down to 1, aux 6 down to 1, XLR 16 down to 1. */
export const X32_BORROW_ORDER = X32_BORROW_SETS.flatMap((set) =>
  x32OutputIndexes(set)
    .reverse()
    .map((index) => ({ set, index })),
)
