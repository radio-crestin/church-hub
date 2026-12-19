import { recordingImportTool } from './recordingImport'
import { recordingImportBrowseTool } from './recordingImportBrowse'
import { recordingImportScanTool } from './recordingImportScan'

/** Importing DAW sessions, stems and multichannel WAVs as recordings. */
export const recordingImportTools = [
  recordingImportBrowseTool,
  recordingImportScanTool,
  recordingImportTool,
] as const
