import { xairStripPath } from './xairStripPath'

/** Which USB return an X Air strip plays when its switch is on. */
export function xairReturnSourceAddress(strip: number): string {
  return `${xairStripPath(strip)}/config/rtnsrc`
}
