import { recordingSettingsTool } from './recordingSettings'
import { usbRoutingGetTool } from './usbRoutingGet'
import { usbRoutingPendingTool } from './usbRoutingPending'
import { usbRoutingRestoreTool } from './usbRoutingRestore'
import { usbRoutingSetTool } from './usbRoutingSet'

/** The console's USB routing (shared by recording, Host FX and monitor mixes), its restore points and the recording choice. */
export const routingTools = [
  usbRoutingGetTool,
  usbRoutingSetTool,
  usbRoutingRestoreTool,
  usbRoutingPendingTool,
  recordingSettingsTool,
] as const
