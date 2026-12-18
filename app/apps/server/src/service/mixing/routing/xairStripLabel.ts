import { xairFxReturnOf } from './xairFxReturnOf'

/** "Ch 10", "the aux return", "FX return 2" */
export function xairStripLabel(strip: number): string {
  const fx = xairFxReturnOf(strip)
  if (strip <= 16) return `Ch ${strip}`
  return fx !== undefined ? `FX return ${fx}` : 'the aux return'
}
