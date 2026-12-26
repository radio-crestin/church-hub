import type { MixingTool } from './types'

/**
 * Every mixing tool, for MCP and its REST twin (POST /api/mixing/tools/{name}),
 * in groups that each load on their own (loadMixingTools).
 */
export const MIXING_TOOL_GROUPS: readonly (() => Promise<
  readonly MixingTool[]
>)[] = [
  async () => (await import('../tools/console')).consoleTools,
  async () => (await import('../tools/mixers')).mixersTools,
  async () => (await import('../tools/console-setup')).consoleSetupTools,
  async () => (await import('../tools/routing')).routingTools,
  async () => (await import('../tools/hostFx')).hostFxTools,
  async () => (await import('../tools/broadcast')).broadcastTools,
  async () => (await import('../tools/listen')).listenTools,
  async () => (await import('../tools/monitor')).monitorTools,
  async () => (await import('../tools/changes')).changesTools,
  async () => (await import('../tools/scenes')).scenesTools,
  async () => (await import('../tools/console-snapshots')).consoleSnapshotTools,
  async () => [
    (await import('../tools/copy-strip/mixingCopyStrip')).mixingCopyStripTool,
  ],
  async () => (await import('../tools/appData')).appDataTools,
  async () => (await import('../tools/map')).mapTools,
  async () => (await import('../tools/proposals')).proposalsTools,
  async () => (await import('../tools/playbooks')).playbooksTools,
  async () => (await import('../tools/question-ui')).questionUiTools,
  async () => (await import('../tools/memory')).memoryTools,
  async () => (await import('../tools/notes')).notesTools,
  async () => (await import('../tools/pages')).pagesTools,
  async () => (await import('../tools/agentPane')).agentPaneTools,
  async () => (await import('../tools/analysis')).analysisTools,
  async () => (await import('../tools/rooms')).roomsTools,
  async () => (await import('../tools/capture')).captureTools,
  async () => (await import('../tools/measure')).measureTools,
  async () => (await import('../tools/performers')).performersTools,
  async () => (await import('../tools/stage')).stageTools,
  async () => (await import('../tools/equipment')).equipmentTools,
  async () => (await import('../tools/obs')).obsTools,
  async () => (await import('../tools/recordings')).recordingsTools,
  async () => (await import('../tools/recordingImport')).recordingImportTools,
  async () =>
    (await import('../tools/recordingTimeline')).recordingTimelineTools,
  async () =>
    (await import('../tools/recordingAnalysis')).recordingAnalysisTools,
  async () => (await import('../tools/mixAnalysis')).mixAnalysisTools,
  async () => (await import('../tools/hearing')).hearingTools,
  async () => (await import('../tools/signal')).signalTools,
  async () => (await import('../tools/ringout')).ringoutTools,
]
