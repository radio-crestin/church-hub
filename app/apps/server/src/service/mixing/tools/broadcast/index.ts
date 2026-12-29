import { broadcastAiMixingTool } from './broadcastAiMixing'
import { broadcastAiMixingCopyTool } from './broadcastAiMixingCopy'
import { broadcastApplyTool } from './broadcastApply'
import { broadcastBusSetTool } from './broadcastBusSet'
import { broadcastChannelAddTool } from './broadcastChannelAdd'
import { broadcastChannelRemoveTool } from './broadcastChannelRemove'
import { broadcastChannelRenameTool } from './broadcastChannelRename'
import { broadcastChannelSetTool } from './broadcastChannelSet'
import { broadcastDiagnoseTool } from './broadcastDiagnose'
import { broadcastEffectsTool } from './broadcastEffects'
import { broadcastEnableTool } from './broadcastEnable'
import { broadcastEventsTool } from './broadcastEvents'
import { broadcastGetTool } from './broadcastGet'
import { broadcastInsertAddTool } from './broadcastInsertAdd'
import { broadcastInsertParamsTool } from './broadcastInsertParams'
import { broadcastInsertRemoveTool } from './broadcastInsertRemove'
import { broadcastInsertSetTool } from './broadcastInsertSet'
import { broadcastOnAirTool } from './broadcastOnAir'
import { broadcastOutputTool } from './broadcastOutput'
import { broadcastPlayTool } from './broadcastPlay'
import { broadcastPlayStopTool } from './broadcastPlayStop'
import { broadcastProfileSaveTool } from './broadcastProfileSave'
import { broadcastProfileSetTool } from './broadcastProfileSet'
import { broadcastProfilesTool } from './broadcastProfiles'
import { broadcastRecordTool } from './broadcastRecord'
import { broadcastRenderTool } from './broadcastRender'
import { broadcastRenderStatusTool } from './broadcastRenderStatus'
import { broadcastResetLoudnessTool } from './broadcastResetLoudness'
import { broadcastRestoreTool } from './broadcastRestore'
import { broadcastRulesSetTool } from './broadcastRulesSet'
import { broadcastSoloTool } from './broadcastSolo'
import { broadcastStatusTool } from './broadcastStatus'
import { broadcastVersionsTool } from './broadcastVersions'

/**
 * The broadcast mix (CH-299): the livestream's own mix on the virtual mixer, made on this computer from the
 * console's USB inputs; its setup, chains, profiles and rules, output and failover, recording, playback and render.
 */
export const broadcastTools = [
  broadcastStatusTool,
  broadcastGetTool,
  broadcastApplyTool,
  broadcastChannelAddTool,
  broadcastChannelRemoveTool,
  broadcastChannelRenameTool,
  broadcastChannelSetTool,
  broadcastBusSetTool,
  broadcastEffectsTool,
  broadcastInsertParamsTool,
  broadcastInsertSetTool,
  broadcastInsertAddTool,
  broadcastInsertRemoveTool,
  broadcastEnableTool,
  broadcastRecordTool,
  broadcastEventsTool,
  broadcastDiagnoseTool,
  broadcastVersionsTool,
  broadcastRestoreTool,
  broadcastResetLoudnessTool,
  broadcastPlayTool,
  broadcastPlayStopTool,
  broadcastRenderTool,
  broadcastRenderStatusTool,
  broadcastProfilesTool,
  broadcastProfileSetTool,
  broadcastProfileSaveTool,
  broadcastRulesSetTool,
  broadcastOutputTool,
  broadcastOnAirTool,
  broadcastSoloTool,
  broadcastAiMixingTool,
  broadcastAiMixingCopyTool,
]
