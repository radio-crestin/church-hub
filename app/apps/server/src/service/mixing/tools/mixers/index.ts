import { listMixersTool } from './listMixersTool'
import { mixerConfigurationApplyTool } from './mixerConfigurationApply'
import { mixerConfigurationSaveTool } from './mixerConfigurationSave'

/** The mixers (consoles and the virtual mixer) and their configurations as agent tools (README: "AI Mixing tools"). */
export const mixersTools = [
  listMixersTool,
  mixerConfigurationSaveTool,
  mixerConfigurationApplyTool,
] as const
