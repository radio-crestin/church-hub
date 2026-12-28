/** The parts of the control bar that go in More when it has no room, the first to stay first. */
export const YIELDING_PARTS = [
  'agent',
  'configuration',
  'changes',
  'clipboard',
] as const

export type YieldingPart = (typeof YIELDING_PARTS)[number]

/** How wide the bar and each of its parts is, a part's gap with it; 0: not there. */
export type BarWidths = Record<
  YieldingPart | 'bar' | 'mixer' | 'history' | 'listen' | 'more',
  number
>

/** Whether each is in the bar; when not, it is in More. */
export type BarArrangement = Record<YieldingPart, boolean>

/**
 * What the bar shows at its width, in one row. The mixer, Undo and Redo,
 * Listen and More always stay: the mixer's name shortens when even they have
 * no room.
 */
export function arrangeBar(widths: BarWidths): BarArrangement {
  let free =
    widths.bar - widths.mixer - widths.history - widths.listen - widths.more
  const arrangement = {} as BarArrangement
  for (const part of YIELDING_PARTS) {
    free -= widths[part]
    arrangement[part] = free >= 0
  }
  return arrangement
}
