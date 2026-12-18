import { hostFxAddTool } from './hostFxAdd'
import { hostFxEditorTool } from './hostFxEditor'
import { hostFxEffectsTool } from './hostFxEffects'
import { hostFxFindTool } from './hostFxFind'
import { hostFxParamsTool } from './hostFxParams'
import { hostFxPingRoutingTool } from './hostFxPingRouting'
import { hostFxPluginFoldersTool } from './hostFxPluginFolders'
import { hostFxPluginsTool } from './hostFxPlugins'
import { hostFxPresetSaveTool } from './hostFxPresetSave'
import { hostFxPresetsTool } from './hostFxPresets'
import { hostFxRemoveTool } from './hostFxRemove'
import { hostFxRoutingApplyTool } from './hostFxRoutingApply'
import { hostFxRoutingPlanTool } from './hostFxRoutingPlan'
import { hostFxRoutingRemoveTool } from './hostFxRoutingRemove'
import { hostFxRoutingStatusTool } from './hostFxRoutingStatus'
import { hostFxSetTool } from './hostFxSet'
import { hostFxSettingsTool } from './hostFxSettings'
import { hostFxSlotsTool } from './hostFxSlots'
import { hostFxVoiceIsolatorTool } from './hostFxVoiceIsolator'
import { songRecallHostFxTool } from './songRecallHostFx'
import { songSaveHostFxTool } from './songSaveHostFx'

/**
 * Host FX: the console routing that carries a slot's audio to this
 * computer's effects and back; the chain of effects each slot runs (built-in
 * or installed plug-ins); the chains saved with songs; and this computer's
 * Host FX settings and downloads.
 */
export const hostFxTools = [
  hostFxRoutingPlanTool,
  hostFxRoutingApplyTool,
  hostFxRoutingRemoveTool,
  hostFxRoutingStatusTool,
  hostFxPingRoutingTool,
  hostFxEffectsTool,
  hostFxFindTool,
  hostFxSlotsTool,
  hostFxAddTool,
  hostFxSetTool,
  hostFxRemoveTool,
  hostFxPluginsTool,
  hostFxPluginFoldersTool,
  hostFxParamsTool,
  hostFxPresetsTool,
  hostFxPresetSaveTool,
  hostFxEditorTool,
  hostFxSettingsTool,
  hostFxVoiceIsolatorTool,
  songSaveHostFxTool,
  songRecallHostFxTool,
] as const
