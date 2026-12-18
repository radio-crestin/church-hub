import { readRouting } from './readRouting'
import { savedCardCarried } from './savedCardCarried'
import type { RecordSource } from './types'
import { type UsbRoutingReport, usbRoutingReport } from './usbRoutingReport'
import { currentConsole } from '../recordings/currentConsole'

/**
 * The connected console's USB routing: what it records and what it plays back, what a multitrack recording would
 * change (X Air: the recording plan for the sound card saved for the console), and routing waiting to be put back.
 * AI Mixing: usb_routing_get.
 */
export async function getUsbRouting(
  source: RecordSource = 'channels',
): Promise<UsbRoutingReport> {
  const { session, key } = currentConsole()
  const snapshot = await readRouting(session)
  return usbRoutingReport(snapshot, key, {
    source,
    ...savedCardCarried(key, snapshot.kind),
  })
}
