import { usbRoutingGetTool } from './usbRoutingGet'

/** The console's USB routing (shared by recording, Host FX and monitor mixes). */
export const routingTools = [usbRoutingGetTool] as const
