import { xairStripPath } from './xairStripPath'

export function xairStripNameAddress(strip: number): string {
  return `${xairStripPath(strip)}/config/name`
}
