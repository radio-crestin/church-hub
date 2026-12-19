import { appHearingSettingsTool } from './appHearingSettings'
import { audioHearTool } from './audioHear'

/** Hearing: clips heard by an audio model, only while an administrator allows audio to leave this computer. */
export const hearingTools = [audioHearTool, appHearingSettingsTool] as const
