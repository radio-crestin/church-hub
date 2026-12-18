/** X32 output sources: 0 OFF, 1-3 Main L/R/M-C, 4-19 Bus, 20-25 Matrix, 26-57 Ch direct outs, 58-65 Aux, 66-73 FX, 74-75 Monitor, 76 Talkback. */
export function x32OutputSourceLabel(value: number): string {
  if (!Number.isInteger(value) || value < 0) return 'unknown'
  if (value === 0) return 'OFF'
  if (value <= 3) return ['Main L', 'Main R', 'Main M/C'][value - 1] as string
  if (value <= 19) return `Bus ${value - 3}`
  if (value <= 25) return `Matrix ${value - 19}`
  if (value <= 57) return `Ch ${value - 25}`
  if (value <= 65) return `Aux ${value - 57}`
  if (value <= 73)
    return `FX ${Math.floor((value - 66) / 2) + 1}${value % 2 === 0 ? 'L' : 'R'}`
  if (value <= 75) return `Monitor ${value === 74 ? 'L' : 'R'}`
  return value === 76 ? 'Talkback' : `source ${value}`
}
