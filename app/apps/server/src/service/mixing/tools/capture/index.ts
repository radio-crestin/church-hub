import { captureConfigureMixerInputTool } from './captureConfigureMixerInput'
import { captureGetSetupTool } from './captureGetSetup'
import { captureLevelCheckTool } from './captureLevelCheck'
import { captureListSetupsTool } from './captureListSetups'
import { captureRemoveSetupTool } from './captureRemoveSetup'
import { captureRestoreMixerInputTool } from './captureRestoreMixerInput'
import { captureSaveSetupTool } from './captureSaveSetup'

/**
 * Measurement-mic capture setups (AI Mixing's capture-tools): saved setups,
 * and the console input configured for the mic, put back, and its level
 * checked on the console's meter. Listing audio devices and checking the
 * computer's capture come with the audio process (CH-292).
 */
export const captureTools = [
  captureListSetupsTool,
  captureGetSetupTool,
  captureSaveSetupTool,
  captureRemoveSetupTool,
  captureConfigureMixerInputTool,
  captureRestoreMixerInputTool,
  captureLevelCheckTool,
] as const
