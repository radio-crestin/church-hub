import { xairStripPath } from './xairStripPath'

/** The switch that makes an X Air strip play its USB return. */
export function xairReturnAddress(strip: number): string {
  return `${xairStripPath(strip)}/preamp/rtnsw`
}
