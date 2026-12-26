import { listMixersTool } from './listMixersTool'
import { mixerConfigurationApplyTool } from './mixerConfigurationApply'
import { mixerConfigurationSaveTool } from './mixerConfigurationSave'
import { mixerCreateTool } from './mixerCreate'
import { mixerInputsTool } from './mixerInputs'

/** The mixers (consoles and the virtual mixers) and their configurations as agent tools (README: "AI Mixing tools"). */
export const mixersTools = [
  listMixersTool,
  mixerInputsTool,
  mixerCreateTool,
  mixerConfigurationSaveTool,
  mixerConfigurationApplyTool,
] as const
