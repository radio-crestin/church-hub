import { type SoloRoute, soloRoute } from './soloRoute'
import { hostFxExtraAddresses } from '../../../hostfx/plan/hostFxExtraAddresses'
import { activeConsoleId } from '../../../hostfx/slots/activeConsoleId'
import { readConsoleRouting } from '../../../hostfx/slots/readConsoleRouting'
import { serviceLiveNow } from '../../../measure/live/serviceLiveNow'
import { channelNamesNow } from '../../../recordings/recorder/channelNamesNow'
import type { RoutingSnapshot } from '../../../routing/types'
import { USB_CHANNELS } from '../../../routing/usbChannels'
import { activeSoloLoop } from '../../../soloLoop/activeSoloLoop'
import { tapClaims } from '../../taps/tapClaims'
import { x32TapAddresses } from '../../taps/x32TapAddresses'
import { usbSends } from '../../usbSends'
import { keptSends } from '../keptSends'

/** What a solo route reads besides the routing. */
export const soloRouteAddresses = (kind: RoutingSnapshot['kind']) =>
  kind === 'x32' ? x32TapAddresses() : []

/** How the solo bus reaches this computer on a routing already read, planned around everything else that uses the USB. */
export function soloRouteOn(
  snapshot: RoutingSnapshot,
  count: number = USB_CHANNELS[snapshot.kind],
): SoloRoute {
  const names = channelNamesNow()
  const sends = usbSends(snapshot, count, names)
  const claims = tapClaims(activeConsoleId(), snapshot)
  return soloRoute(snapshot, {
    sends,
    kept: keptSends(snapshot, sends, claims, names, serviceLiveNow()),
    names,
    loop: activeSoloLoop(),
  })
}

/** The connected console's, read now. */
export const readSoloSnapshot = () =>
  readConsoleRouting((kind) => [
    ...hostFxExtraAddresses(kind),
    ...soloRouteAddresses(kind),
  ])
