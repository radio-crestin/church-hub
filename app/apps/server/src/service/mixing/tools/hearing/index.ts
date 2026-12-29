import { appHearingCodexTool } from './appHearingCodex'
import { appHearingCodexSignInTool } from './appHearingCodexSignIn'
import { appHearingSettingsTool } from './appHearingSettings'
import { audioHearTool } from './audioHear'

/** Hearing: clips heard by an audio model, unless hearing was turned off on this computer. */
export const hearingTools = [
  audioHearTool,
  appHearingSettingsTool,
  appHearingCodexTool,
  appHearingCodexSignInTool,
] as const
