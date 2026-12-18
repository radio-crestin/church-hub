import { type PlanText, text } from '../../planText/planText'

/** X32 output sources in words: 0 OFF, 1-3 Main L/R/M-C, 4-19 Bus, 20-25 Matrix, 26-57 Ch direct outs, 58-65 Aux, 66-73 FX, 74-75 Monitor, 76 Talkback. */
export function x32OutputSourceText(value: number): PlanText {
  if (!Number.isInteger(value) || value < 0) return text('label.unknown')
  if (value === 0) return text('label.off')
  if (value <= 3)
    return text(
      ['label.mainL', 'label.mainR', 'label.mainMono'][value - 1] as string,
    )
  if (value <= 19) return text('label.bus', { n: value - 3 })
  if (value <= 25) return text('label.matrix', { n: value - 19 })
  if (value <= 57) return text('label.ch', { n: value - 25 })
  if (value <= 65) return text('label.aux', { n: value - 57 })
  if (value <= 73)
    return text('label.fxSide', {
      n: Math.floor((value - 66) / 2) + 1,
      side: value % 2 === 0 ? 'L' : 'R',
    })
  if (value <= 75)
    return text('label.monitor', { side: value === 74 ? 'L' : 'R' })
  return value === 76
    ? text('label.talkback')
    : text('label.source', { n: value })
}
