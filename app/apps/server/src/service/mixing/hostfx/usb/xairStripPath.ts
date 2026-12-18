import { pad2 } from '@church-hub/mixer-osc'

import { xairFxReturnOf } from './xairFxReturnOf'

/** An X Air strip's path: "/ch/05", "/rtn/aux", "/rtn/2". */
export function xairStripPath(strip: number): string {
  const fx = xairFxReturnOf(strip)
  if (strip <= 16) return `/ch/${pad2(strip)}`
  return fx !== undefined ? `/rtn/${fx}` : '/rtn/aux'
}
