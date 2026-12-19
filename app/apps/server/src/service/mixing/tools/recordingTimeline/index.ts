import { recordingMixerDiffTool } from './recordingMixerDiff'
import { recordingMixerStateTool } from './recordingMixerState'
import { recordingMixerTimelineTool } from './recordingMixerTimeline'

/** A recording's mixer timeline: the console's state at its start and every change while it ran. */
export const recordingTimelineTools = [
  recordingMixerTimelineTool,
  recordingMixerStateTool,
  recordingMixerDiffTool,
] as const
