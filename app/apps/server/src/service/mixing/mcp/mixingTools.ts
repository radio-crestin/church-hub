import type { MixingTool } from './types'
import { agentPaneTools } from '../tools/agentPane'
import { analysisTools } from '../tools/analysis'
import { appDataTools } from '../tools/appData'
import { broadcastTools } from '../tools/broadcast'
import { captureTools } from '../tools/capture'
import { changesTools } from '../tools/changes'
import { consoleTools } from '../tools/console'
import { consoleSetupTools } from '../tools/console-setup'
import { consoleSnapshotTools } from '../tools/console-snapshots'
import { mixingCopyStripTool } from '../tools/copy-strip/mixingCopyStrip'
import { equipmentTools } from '../tools/equipment'
import { hearingTools } from '../tools/hearing'
import { hostFxTools } from '../tools/hostFx'
import { listenTools } from '../tools/listen'
import { mapTools } from '../tools/map'
import { measureTools } from '../tools/measure'
import { memoryTools } from '../tools/memory'
import { mixAnalysisTools } from '../tools/mixAnalysis'
import { mixersTools } from '../tools/mixers'
import { monitorTools } from '../tools/monitor'
import { notesTools } from '../tools/notes'
import { obsTools } from '../tools/obs'
import { pagesTools } from '../tools/pages'
import { performersTools } from '../tools/performers'
import { playbooksTools } from '../tools/playbooks'
import { proposalsTools } from '../tools/proposals'
import { questionUiTools } from '../tools/question-ui'
import { recordingAnalysisTools } from '../tools/recordingAnalysis'
import { recordingImportTools } from '../tools/recordingImport'
import { recordingsTools } from '../tools/recordings'
import { recordingTimelineTools } from '../tools/recordingTimeline'
import { ringoutTools } from '../tools/ringout'
import { roomsTools } from '../tools/rooms'
import { routingTools } from '../tools/routing'
import { scenesTools } from '../tools/scenes'
import { signalTools } from '../tools/signal'
import { stageTools } from '../tools/stage'

/** Every mixing tool, for MCP and its REST twin (POST /api/mixing/tools/{name}). */
export const MIXING_TOOLS: readonly MixingTool[] = [
  ...consoleTools,
  ...mixersTools,
  ...consoleSetupTools,
  ...routingTools,
  ...hostFxTools,
  ...broadcastTools,
  ...listenTools,
  ...monitorTools,
  ...changesTools,
  ...scenesTools,
  ...consoleSnapshotTools,
  mixingCopyStripTool,
  ...appDataTools,
  ...mapTools,
  ...proposalsTools,
  ...playbooksTools,
  ...questionUiTools,
  ...memoryTools,
  ...notesTools,
  ...pagesTools,
  ...agentPaneTools,
  ...analysisTools,
  ...roomsTools,
  ...captureTools,
  ...measureTools,
  ...performersTools,
  ...stageTools,
  ...equipmentTools,
  ...obsTools,
  ...recordingsTools,
  ...recordingImportTools,
  ...recordingTimelineTools,
  ...recordingAnalysisTools,
  ...mixAnalysisTools,
  ...hearingTools,
  ...signalTools,
  ...ringoutTools,
]

/** A tool by its name, or undefined. */
export function findMixingTool(name: string): MixingTool | undefined {
  return MIXING_TOOLS.find((tool) => tool.name === name)
}
