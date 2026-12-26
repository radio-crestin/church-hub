import { recordingImportTool } from './recordingImport'
import { recordingImportAiMixingTool } from './recordingImportAiMixing'
import { recordingImportAiMixingCancelTool } from './recordingImportAiMixingCancel'
import { recordingImportAiMixingScanTool } from './recordingImportAiMixingScan'
import { recordingImportBrowseTool } from './recordingImportBrowse'
import { recordingImportScanTool } from './recordingImportScan'

/** Importing DAW sessions, stems, multichannel WAVs and AI Mixing's recordings as recordings. */
export const recordingImportTools = [
  recordingImportBrowseTool,
  recordingImportScanTool,
  recordingImportTool,
  recordingImportAiMixingScanTool,
  recordingImportAiMixingTool,
  recordingImportAiMixingCancelTool,
] as const
