import { pad2 } from '@church-hub/mixer-osc'

import { xairFxReturnOf } from './xairFxReturnOf'

/** An X Air strip's path by its number: "/ch/05", "/rtn/aux" (17), "/rtn/2" (FX return 2 is 22). */
function xairStripPath(strip: number): string {
  const fx = xairFxReturnOf(strip)
  if (strip <= 16) return `/ch/${pad2(strip)}`
  return fx !== undefined ? `/rtn/${fx}` : '/rtn/aux'
}

/** The X Air addresses routing reads, by strip or USB number. */
export const xairAddress = {
  /** The strip's USB return switch. */
  returnSwitch: (strip: number) => `${xairStripPath(strip)}/preamp/rtnsw`,
  /** Which USB return the strip plays: a channel any of USB 1-18, the returns a pair (U0102 … U1718). */
  returnSource: (strip: number) => `${xairStripPath(strip)}/config/rtnsrc`,
  name: (strip: number) => `${xairStripPath(strip)}/config/name`,
  /** The socket a channel takes. */
  insrc: (channel: number) => `/ch/${pad2(channel)}/config/insrc`,
  sendSource: (usb: number) => `/routing/usb/${pad2(usb)}/src`,
  sendTap: (usb: number) => `/routing/usb/${pad2(usb)}/pos`,
}
